import prisma from "../db";
import { Prisma } from "@/generated/prisma/client";
import { badRequest, conflict } from "@/lib/http";

function dec(n: number) {
  return new Prisma.Decimal(n);
}
function num(d: Prisma.Decimal | number | null | undefined) {
  if (d == null) return 0;
  return typeof d === "number" ? d : Number(d);
}
function toYMD(dt: Date) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

async function nextBatchCode(tx: Prisma.TransactionClient, occurredAt: Date) {
  const day = toYMD(occurredAt);
  const prefix = `BTL-${day}-`;

  const start = new Date(occurredAt);
  start.setHours(0, 0, 0, 0);
  const end = new Date(occurredAt);
  end.setHours(23, 59, 59, 999);

  const countToday = await tx.finishedGoodBatch.count({
    where: {
      bottledAt: { gte: start, lte: end },
      code: { startsWith: prefix },
    },
  });

  return `${prefix}${String(countToday + 1).padStart(4, "0")}`;
}

type Args = {
  occurredAt?: string;
  reference?: string | null;
  notes?: string | null;

  fromVesselId: string;
  finishedGoodId: string;

  bottles: number;
  boxes?: number | null;
  extraLossLiters?: number | null;
};

export async function applyBottling(args: Args) {
  return prisma.$transaction(async (tx) => {
    const occurredAt = args.occurredAt ? new Date(args.occurredAt) : new Date();

    const vessel = await tx.vessel.findUnique({
      where: { id: args.fromVesselId },
      select: {
        id: true,
        name: true,
        currentLotId: true,
        currentLiters: true,
        capacityLiters: true,
      },
    });
    if (!vessel)
      throw badRequest("fromVesselId not found", {
        fromVesselId: args.fromVesselId,
      });

    if (!vessel.currentLotId) {
      throw badRequest("Vessel is empty (no current lot)", {
        fromVesselId: args.fromVesselId,
      });
    }

    const fg = await tx.finishedGood.findUnique({
      where: { id: args.finishedGoodId },
      select: { id: true, sku: true, mlPerBottle: true, name: true },
    });
    if (!fg)
      throw badRequest("finishedGoodId not found", {
        finishedGoodId: args.finishedGoodId,
      });

    const litersNeeded = (args.bottles * fg.mlPerBottle) / 1000;
    const extraLoss = args.extraLossLiters ?? 0;
    const totalOut = litersNeeded + extraLoss;

    const current = num(vessel.currentLiters);
    if (totalOut > current + 1e-9) {
      throw conflict("Not enough liters in vessel for bottling", {
        has: current,
        litersNeeded,
        extraLoss,
        totalOut,
      });
    }

    // movement header
    const movement = await tx.movement.create({
      data: {
        type: "BOTTLING",
        occurredAt,
        reference: args.reference ?? null,
        notes: args.notes ?? null,
      },
    });

    // batch code (retry on unique collision)
    let batchId: string | null = null;
    let batchCode: string | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = await nextBatchCode(tx, occurredAt);
      try {
        const batch = await tx.finishedGoodBatch.create({
          data: {
            finishedGoodId: fg.id,
            code,
            bottledAt: occurredAt,
            bottles: args.bottles,
            boxes: args.boxes ?? null,
            notes: args.notes ?? null,
          },
        });
        batchId = batch.id;
        batchCode = batch.code;
        break;
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === "P2002"
        )
          continue;
        throw e;
      }
    }

    if (!batchId || !batchCode)
      throw conflict("Could not allocate batch code (retry)");

    // stock
    await tx.finishedGoodStock.create({
      data: {
        batchId,
        bottlesAvailable: args.bottles,
        boxesAvailable: args.boxes ?? null,
      },
    });

    // movement line (from vessel -> bottled goods)
    await tx.movementLine.create({
      data: {
        movementId: movement.id,
        liters: dec(litersNeeded), // litros que fueron a botellas (no incluye merma)
        fromVesselId: vessel.id,
        toVesselId: null,
        lotId: vessel.currentLotId,
        finishedGoodBatchId: batchId,
      },
    });

    // (opcional) registrar merma como line adicional tipo ADJUSTMENT? acá lo registramos como otra line BOTTLING sin batch
    if (extraLoss > 0) {
      await tx.movementLine.create({
        data: {
          movementId: movement.id,
          liters: dec(extraLoss),
          fromVesselId: vessel.id,
          toVesselId: null,
          lotId: vessel.currentLotId,
          finishedGoodBatchId: null,
        },
      });
    }

    // update vessel liters
    const newLiters = current - totalOut;
    await tx.vessel.update({
      where: { id: vessel.id },
      data: {
        currentLiters: dec(Math.max(0, newLiters)),
        currentLotId: newLiters <= 1e-9 ? null : vessel.currentLotId,
      },
    });

    const updatedVessel = await tx.vessel.findUnique({
      where: { id: vessel.id },
      include: { currentLot: true, sector: true },
    });

    const batch = await tx.finishedGoodBatch.findUnique({
      where: { id: batchId },
      include: { finishedGood: true, stock: true },
    });

    return {
      movement,
      batch,
      batchCode,
      litersNeeded,
      extraLoss,
      totalOut,
      updatedVessel,
    };
  });
}
