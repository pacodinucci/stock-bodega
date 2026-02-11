import prisma from "../db";
import { Prisma } from "@/generated/prisma/client";
import { HttpError } from "@/lib/http";

function dec(n: number) {
  return new Prisma.Decimal(n);
}
function num(d: Prisma.Decimal | number | null | undefined) {
  if (d == null) return 0;
  return typeof d === "number" ? d : Number(d);
}

type Args = {
  vesselId: string;
  occurredAt?: string;
  reference?: string | null;
  reason?: string | null;
  deltaLiters: number;
  lotId?: string | null;
};

export async function applyVesselAdjustment(args: Args) {
  return prisma.$transaction(async (tx) => {
    const occurredAt = args.occurredAt ? new Date(args.occurredAt) : new Date();

    if (!Number.isFinite(args.deltaLiters) || args.deltaLiters === 0) {
      throw new HttpError(400, "deltaLiters must be a non-zero number");
    }

    const vessel = await tx.vessel.findUnique({
      where: { id: args.vesselId },
      select: {
        id: true,
        name: true,
        currentLotId: true,
        currentLiters: true,
        capacityLiters: true,
      },
    });

    if (!vessel) {
      throw new HttpError(404, "Vessel not found", { vesselId: args.vesselId });
    }

    const currentLiters = num(vessel.currentLiters);
    const capacity =
      vessel.capacityLiters != null ? Number(vessel.capacityLiters) : null;

    // lote actual o lote provisto (solo si el vessel está vacío y delta > 0)
    let lotId = vessel.currentLotId;

    if (!lotId) {
      if (args.deltaLiters < 0) {
        throw new HttpError(
          409,
          "Cannot subtract liters from an empty vessel",
          {
            vesselId: vessel.id,
            currentLiters,
            deltaLiters: args.deltaLiters,
          },
        );
      }

      if (!args.lotId) {
        throw new HttpError(
          400,
          "lotId is required when adjusting an empty vessel with positive delta",
        );
      }

      const lotExists = await tx.wineLot.findUnique({
        where: { id: args.lotId },
        select: { id: true },
      });
      if (!lotExists) {
        throw new HttpError(400, "Invalid lotId", { lotId: args.lotId });
      }

      lotId = args.lotId;
    } else {
      // si el vessel ya tiene lote, NO permitimos cambiarlo con adjustment
      if (args.lotId && args.lotId !== lotId) {
        throw new HttpError(
          400,
          "Cannot change lotId via adjustment. Use movements/blend instead.",
          {
            currentLotId: lotId,
            providedLotId: args.lotId,
          },
        );
      }
    }

    const newLiters = currentLiters + args.deltaLiters;

    if (newLiters < -1e-9) {
      throw new HttpError(409, "Resulting liters cannot be negative", {
        vesselId: vessel.id,
        currentLiters,
        deltaLiters: args.deltaLiters,
        newLiters,
      });
    }

    if (capacity != null && newLiters > capacity + 1e-9) {
      throw new HttpError(409, "Capacity exceeded for vessel", {
        vesselId: vessel.id,
        capacity,
        currentLiters,
        deltaLiters: args.deltaLiters,
        newLiters,
      });
    }

    const signLabel = args.deltaLiters > 0 ? "INCREASE" : "DECREASE";
    const autoNote = `ADJUSTMENT ${signLabel}: delta=${args.deltaLiters}L`;

    // Movement header
    const movement = await tx.movement.create({
      data: {
        type: "ADJUSTMENT",
        occurredAt,
        reference: args.reference ?? null,
        notes: args.reason ? `${autoNote} — ${args.reason}` : autoNote,
      },
    });

    // Line: liters siempre > 0 (ABS) para cumplir CHECK liters > 0
    await tx.movementLine.create({
      data: {
        movementId: movement.id,
        liters: dec(Math.abs(args.deltaLiters)),
        fromVesselId: vessel.id,
        toVesselId: null,
        lotId: lotId!,
        finishedGoodBatchId: null,
      },
    });

    // Update vessel
    const finalLiters = Math.max(0, newLiters);
    const finalLotId = finalLiters <= 1e-9 ? null : lotId;

    const updatedVessel = await tx.vessel.update({
      where: { id: vessel.id },
      data: {
        currentLiters: dec(finalLiters),
        currentLotId: finalLotId,
      },
      include: { currentLot: true, sector: true },
    });

    return {
      movement,
      vessel: updatedVessel,
      before: { liters: currentLiters, lotId },
      after: { liters: finalLiters, lotId: finalLotId },
    };
  });
}
