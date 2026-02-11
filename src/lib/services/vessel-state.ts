import prisma from "../db";
import { getFlatCompositionForLot } from "@/lib/services/wine-lot-composition";

function num(d: unknown): number {
  if (d == null) return 0;
  if (typeof d === "number") return Number.isFinite(d) ? d : 0;
  // Prisma Decimal suele serializarse como string/Decimal.js
  const n = Number(d as any);
  return Number.isFinite(n) ? n : 0;
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}

export async function getVesselState(vesselId: string) {
  const vessel = await prisma.vessel.findUnique({
    where: { id: vesselId },
    include: { sector: true },
  });

  if (!vessel) {
    // no tiramos Response; tiramos Error para que route lo convierta
    throw new Error(`Vessel not found: ${vesselId}`);
  }

  const currentLiters = num(vessel.currentLiters);
  const currentLotId = vessel.currentLotId;

  // ✅ Caso vacío (o inconsistente)
  if (!currentLotId || currentLiters <= 1e-9) {
    return {
      vessel,
      currentLot: null as null,
      historySummary: await getVesselHistorySummary(vesselId),
    };
  }

  // ✅ Cargar lote (por separado)
  const currentLot = await prisma.wineLot.findUnique({
    where: { id: currentLotId },
    select: {
      id: true,
      code: true,
      name: true,
      vintage: true,
      varietal: true,
      isComposite: true,
    },
  });

  if (!currentLot) {
    return {
      vessel,
      currentLot: null as null,
      warning: {
        message: "Vessel.currentLotId points to a non-existing WineLot",
        currentLotId,
      },
      historySummary: await getVesselHistorySummary(vesselId),
    };
  }

  // ✅ composición plana (ratios suman ~1)
  const flat = await getFlatCompositionForLot(currentLotId);

  // ✅ litros absolutos por lote base
  const composition = flat.map((c) => ({
    lot: c.lot,
    ratio: c.ratio,
    baseLiters: round3(c.ratio * currentLiters),
  }));

  return {
    vessel,
    currentLot: {
      id: currentLot.id,
      code: currentLot.code,
      name: currentLot.name ?? null,
      vintage: currentLot.vintage ?? null,
      varietal: currentLot.varietal ?? null,
      isComposite: currentLot.isComposite,
      currentLiters: round3(currentLiters),
      composition,
    },
    historySummary: await getVesselHistorySummary(vesselId),
  };
}

/**
 * Resumen de historial (últimas líneas relacionadas con el vessel)
 */
async function getVesselHistorySummary(vesselId: string) {
  const lines = await prisma.movementLine.findMany({
    where: {
      OR: [{ fromVesselId: vesselId }, { toVesselId: vesselId }],
    },
    orderBy: [
      { movement: { occurredAt: "desc" } }, // ✅ historial real
      { id: "desc" },
    ],
    take: 10,
    include: {
      movement: { select: { id: true, type: true, occurredAt: true } },
      lot: { select: { id: true, code: true, name: true } },
      fromVessel: { select: { id: true, name: true, code: true } },
      toVessel: { select: { id: true, name: true, code: true } },
      finishedGoodBatch: { select: { id: true, code: true } },
    },
  });

  return {
    lastMovements: lines.map((l) => ({
      movementId: l.movementId,
      type: l.movement.type,
      occurredAt: l.movement.occurredAt,
      liters: num(l.liters),
      lot: l.lot,
      from: l.fromVessel,
      to: l.toVessel,
      finishedGoodBatch: l.finishedGoodBatch,
    })),
  };
}
