// src/lib/services/bottling.ts
import prisma from "../db";
import { Prisma } from "@/generated/prisma/client";
import { badRequest, conflict } from "@/lib/http";

function toNumberOrThrow(
  v: Prisma.Decimal | number | string | null | undefined,
  ctx: string,
): number {
  if (v === null || v === undefined) return 0;

  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw badRequest(`${ctx} is not a finite number`);
    return v;
  }

  if (typeof v === "string") {
    const n = Number(v);
    if (!Number.isFinite(n)) throw badRequest(`${ctx} is not a finite number`);
    return n;
  }

  const anyV = v as any;

  if (typeof anyV.toNumber === "function") {
    const n = anyV.toNumber();
    if (!Number.isFinite(n)) throw badRequest(`${ctx} is not a finite number`);
    return n;
  }

  if (typeof anyV.toString === "function") {
    const n = Number(anyV.toString());
    if (!Number.isFinite(n)) throw badRequest(`${ctx} is not a finite number`);
    return n;
  }

  const n = Number(v as any);
  if (!Number.isFinite(n)) throw badRequest(`${ctx} is not a finite number`);
  return n;
}

function dec(n: number, ctx = "decimal"): Prisma.Decimal {
  if (!Number.isFinite(n)) {
    throw badRequest(`${ctx} is not a finite number`, { value: n });
  }
  return new Prisma.Decimal(n);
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
  fromVesselId: string;

  mlPerBottle: number; // hoy 750
  bottles: number;

  finishedGoodId?: string | null;

  extraLossLiters?: number | null;
  notes?: string | null;
};

export async function applyBottling(args: Args) {
  // ✅ IMPORTANT: aumentar tiempos de la transacción
  // Si tu DB / FS / OneDrive está lento, esto evita que Prisma cierre la tx antes de tiempo.
  return prisma.$transaction(
    async (tx) => {
      const occurredAt = new Date(); // ✅ ya no viene por payload
      const extraLoss = args.extraLossLiters ?? 0;

      // basic validations
      if (!args.fromVesselId?.trim()) {
        throw badRequest("fromVesselId is required");
      }
      if (!Number.isFinite(args.bottles) || args.bottles <= 0) {
        throw badRequest("bottles must be a positive integer", {
          bottles: args.bottles,
        });
      }
      if (!Number.isFinite(args.mlPerBottle) || args.mlPerBottle <= 0) {
        throw badRequest("mlPerBottle must be a positive integer", {
          mlPerBottle: args.mlPerBottle,
        });
      }
      if (!Number.isFinite(extraLoss) || extraLoss < 0) {
        throw badRequest("extraLossLiters must be >= 0", { extraLoss });
      }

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

      if (!vessel) {
        throw badRequest("fromVesselId not found", {
          fromVesselId: args.fromVesselId,
        });
      }

      if (!vessel.currentLotId) {
        throw badRequest("Vessel is empty (no current lot)", {
          fromVesselId: args.fromVesselId,
        });
      }

      // ✅ finishedGood: si viene id lo usamos; si no, lo resolvemos por mlPerBottle
      let fg: null | {
        id: string;
        sku: string;
        mlPerBottle: number;
        name: string;
      } = null;

      if (args.finishedGoodId) {
        const found = await tx.finishedGood.findUnique({
          where: { id: args.finishedGoodId },
          select: { id: true, sku: true, mlPerBottle: true, name: true },
        });

        if (!found) {
          throw badRequest("finishedGoodId not found", {
            finishedGoodId: args.finishedGoodId,
          });
        }

        if (Number(found.mlPerBottle) !== Number(args.mlPerBottle)) {
          throw badRequest("mlPerBottle does not match finished good", {
            mlPerBottle: args.mlPerBottle,
            finishedGoodMlPerBottle: found.mlPerBottle,
          });
        }

        fg = found;
      } else {
        const found = await tx.finishedGood.findFirst({
          where: { mlPerBottle: args.mlPerBottle },
          select: { id: true, sku: true, mlPerBottle: true, name: true },
          orderBy: { updatedAt: "desc" },
        });

        if (found) {
          fg = found;
        } else {
          // ✅ auto-create si no existe
          const sku = `BOT-${args.mlPerBottle}`;
          const name = `Botella ${args.mlPerBottle} ml`;

          try {
            const created = await tx.finishedGood.create({
              data: { sku, name, mlPerBottle: args.mlPerBottle },
              select: { id: true, sku: true, mlPerBottle: true, name: true },
            });
            fg = created;
          } catch (e: any) {
            if (
              e instanceof Prisma.PrismaClientKnownRequestError &&
              e.code === "P2002"
            ) {
              const again = await tx.finishedGood.findUnique({
                where: { sku },
                select: { id: true, sku: true, mlPerBottle: true, name: true },
              });
              if (!again) throw e;
              fg = again;
            } else {
              throw e;
            }
          }
        }
      }

      if (!fg) {
        throw conflict("Could not resolve FinishedGood", {
          mlPerBottle: args.mlPerBottle,
        });
      }

      const litersNeeded = (args.bottles * fg.mlPerBottle) / 1000;
      const totalOut = litersNeeded + extraLoss;

      const current = toNumberOrThrow(
        vessel.currentLiters as any,
        "currentLiters",
      );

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
          reference: null,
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
              boxes: null,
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

      if (!batchId || !batchCode) {
        throw conflict("Could not allocate batch code (retry)");
      }

      await tx.finishedGoodStock.create({
        data: {
          batchId,
          bottlesAvailable: args.bottles,
          boxesAvailable: null,
        },
      });

      await tx.movementLine.create({
        data: {
          movementId: movement.id,
          liters: dec(litersNeeded, "litersNeeded"),
          fromVesselId: vessel.id,
          toVesselId: null,
          lotId: vessel.currentLotId,
          finishedGoodBatchId: batchId,
        },
      });

      if (extraLoss > 0) {
        await tx.movementLine.create({
          data: {
            movementId: movement.id,
            liters: dec(extraLoss, "extraLossLiters"),
            fromVesselId: vessel.id,
            toVesselId: null,
            lotId: vessel.currentLotId,
            finishedGoodBatchId: null,
          },
        });
      }

      const newLiters = current - totalOut;

      await tx.vessel.update({
        where: { id: vessel.id },
        data: {
          currentLiters: dec(Math.max(0, newLiters), "newLiters"),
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
    },
    {
      // ✅ subimos ambos para evitar "old closed transaction"
      maxWait: 20_000,
      timeout: 20_000,
    },
  );
}
