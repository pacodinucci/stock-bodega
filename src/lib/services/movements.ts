// src/lib/services/movements.ts

import prisma from "../db";
import { Prisma } from "@/generated/prisma/client";
import { badRequest, conflict } from "@/lib/http";

type MovementType =
  | "FILL_INITIAL"
  | "TRANSFER"
  | "BLEND"
  | "BOTTLING"
  | "ADJUSTMENT";

type LineInput = {
  liters: number;
  fromVesselId?: string | null;
  toVesselId?: string | null;
  lotId?: string | null;
};

export type CreateMovementArgs = {
  type: MovementType;
  occurredAt?: string;
  reference?: string | null;
  notes?: string | null;
  lines: LineInput[];
};

function dec(n: number) {
  return new Prisma.Decimal(n);
}

function num(d: Prisma.Decimal | number | null | undefined) {
  if (d == null) return 0;
  return typeof d === "number" ? d : Number(d);
}

function clamp0(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, n);
}

function toYMD(dt: Date) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}${m}${d}`; // YYYYMMDD
}

// diferencia en meses calendario (entero, estilo "meses de crianza")
function monthsBetween(start: Date, end: Date) {
  let months =
    (end.getFullYear() - start.getFullYear()) * 12 +
    (end.getMonth() - start.getMonth());

  // si el día del mes "no alcanzó", restamos 1
  if (end.getDate() < start.getDate()) months -= 1;
  return Math.max(0, months);
}

async function nextBlendCode(
  tx: Prisma.TransactionClient,
  occurredAt: Date,
): Promise<string> {
  const day = toYMD(occurredAt);
  const prefix = `BLD-${day}-`;

  const start = new Date(occurredAt);
  start.setHours(0, 0, 0, 0);
  const end = new Date(occurredAt);
  end.setHours(23, 59, 59, 999);

  const countToday = await tx.wineLot.count({
    where: {
      isComposite: true,
      createdAt: { gte: start, lte: end },
      code: { startsWith: prefix },
    },
  });

  const seq = String(countToday + 1).padStart(4, "0");
  return `${prefix}${seq}`; // BLD-YYYYMMDD-0001
}

// calcula el "inicio de estadía" de un lote en un vessel (última entrada a ese vessel para ese lot)
async function getLotEntryDateIntoVessel(
  tx: Prisma.TransactionClient,
  lotId: string,
  vesselId: string,
  occurredAt: Date,
): Promise<Date | null> {
  const lastIn = await tx.movementLine.findFirst({
    where: {
      lotId,
      toVesselId: vesselId,
      movement: {
        occurredAt: { lt: occurredAt },
      },
    },
    orderBy: {
      movement: { occurredAt: "desc" },
    },
    select: {
      movement: { select: { occurredAt: true } },
    },
  });

  return lastIn?.movement?.occurredAt ?? null;
}

/**
 * ✅ Core: aplica un movimiento usando un tx existente
 * Esto te permite: crear wine-lot + FILL_INITIAL en la misma transacción.
 */
export async function applyMovementTx(
  tx: Prisma.TransactionClient,
  args: CreateMovementArgs,
) {
  const occurredAt = args.occurredAt ? new Date(args.occurredAt) : new Date();

  // 1) Collect vessel IDs involved
  const vesselIds = Array.from(
    new Set(
      args.lines
        .flatMap((l) => [l.fromVesselId, l.toVesselId])
        .filter(Boolean) as string[],
    ),
  );

  const vessels = vesselIds.length
    ? await tx.vessel.findMany({
        where: { id: { in: vesselIds } },
        select: {
          id: true,
          name: true,
          type: true, // ✅ necesitamos esto para crianza
          currentLotId: true,
          currentLiters: true,
          capacityLiters: true,
          isActive: true,
        },
      })
    : [];

  const vesselById = new Map(vessels.map((v) => [v.id, v]));

  // 2) Basic validations (400)
  for (const l of args.lines) {
    if (!l.fromVesselId && !l.toVesselId) {
      throw badRequest("Each line must have fromVesselId or toVesselId.");
    }

    if (l.fromVesselId && !vesselById.has(l.fromVesselId)) {
      throw badRequest("fromVesselId not found", {
        fromVesselId: l.fromVesselId,
      });
    }
    if (l.toVesselId && !vesselById.has(l.toVesselId)) {
      throw badRequest("toVesselId not found", { toVesselId: l.toVesselId });
    }
  }

  // 3) Create Movement (header)
  const movement = await tx.movement.create({
    data: {
      type: args.type as any,
      occurredAt,
      reference: args.reference ?? null,
      notes: args.notes ?? null,
    },
  });

  // Mutable state
  const state = new Map<
    string,
    { currentLotId: string | null; currentLiters: Prisma.Decimal }
  >();

  for (const v of vessels) {
    state.set(v.id, {
      currentLotId: v.currentLotId ?? null,
      currentLiters: v.currentLiters ?? dec(0),
    });
  }

  const getState = (id: string) => {
    const s = state.get(id);
    if (!s) throw badRequest("Missing vessel state", { vesselId: id });
    return s;
  };

  const setState = (id: string, lotId: string | null, liters: number) => {
    state.set(id, { currentLotId: lotId, currentLiters: dec(liters) });
  };

  // Normalize lines: infer lotId from fromVessel if missing
  const normalizedLines = args.lines.map((l) => {
    let lotId = l.lotId ?? null;

    if (!lotId && l.fromVesselId) {
      const s = getState(l.fromVesselId);
      lotId = s.currentLotId;
    }

    return { ...l, lotId };
  });

  // Validate lot presence
  for (const l of normalizedLines) {
    if (l.fromVesselId && !l.lotId) {
      throw badRequest("Source vessel is empty (no current lot)", {
        fromVesselId: l.fromVesselId,
      });
    }
  }

  // Validate source availability + lot match
  for (const l of normalizedLines) {
    if (!l.fromVesselId) continue;

    const s = getState(l.fromVesselId);
    const before = num(s.currentLiters);

    if (l.liters > before + 1e-9) {
      throw badRequest("Not enough liters in source vessel", {
        fromVesselId: l.fromVesselId,
        has: before,
        tried: l.liters,
      });
    }

    if (l.lotId && s.currentLotId && l.lotId !== s.currentLotId) {
      throw badRequest("Lot mismatch for source vessel", {
        fromVesselId: l.fromVesselId,
        currentLotId: s.currentLotId,
        lineLotId: l.lotId,
      });
    }
  }

  // Group by destination vessel
  const byTo = new Map<string, typeof normalizedLines>();
  for (const l of normalizedLines) {
    if (!l.toVesselId) continue;
    const arr = byTo.get(l.toVesselId) ?? [];
    arr.push(l);
    byTo.set(l.toVesselId, arr);
  }

  // ------------------------------------------------------------
  // ✅ CRIANZA: calcular agingMonths por línea (solo salida de BARREL)
  // ------------------------------------------------------------
  const lineAgingMonths: number[] = new Array(normalizedLines.length).fill(0);

  // acumulación por lote (para sumar a WineLot una sola vez)
  // usamos MAX por lotId dentro del movimiento para evitar sumar doble
  const agingDeltaByLotId = new Map<string, number>();

  for (let i = 0; i < normalizedLines.length; i++) {
    const l = normalizedLines[i];
    if (!l.fromVesselId || !l.lotId) continue;

    const fromMeta = vesselById.get(l.fromVesselId);
    if (!fromMeta) continue;

    // solo si sale de barrica
    if (fromMeta.type !== "BARREL") continue;

    const toMeta = l.toVesselId ? vesselById.get(l.toVesselId) : null;

    // si va a otra barrica, no "cortamos" crianza acá (continúa)
    if (toMeta && toMeta.type === "BARREL") continue;

    const entry = await getLotEntryDateIntoVessel(
      tx,
      l.lotId,
      l.fromVesselId,
      occurredAt,
    );

    if (!entry) continue;

    const months = monthsBetween(entry, occurredAt);
    if (months <= 0) continue;

    lineAgingMonths[i] = months;

    const prev = agingDeltaByLotId.get(l.lotId) ?? 0;
    agingDeltaByLotId.set(l.lotId, Math.max(prev, months));
  }

  // ------------------------------------------------------------
  // ✅ LITERS: traer liters actuales de los lotes involucrados
  // ------------------------------------------------------------
  const lotIdsTouched = Array.from(
    new Set(normalizedLines.map((l) => l.lotId).filter(Boolean) as string[]),
  );

  const lotsTouched = lotIdsTouched.length
    ? await tx.wineLot.findMany({
        where: { id: { in: lotIdsTouched } },
        select: { id: true, liters: true, isComposite: true },
      })
    : [];

  const lotById = new Map(lotsTouched.map((l) => [l.id, l]));

  // Estado mutable de liters por lote
  const lotLiters = new Map<string, number>();
  for (const l of lotsTouched) {
    lotLiters.set(l.id, num(l.liters));
  }

  const addLotLiters = (lotId: string, delta: number) => {
    const prev = lotLiters.get(lotId) ?? 0;
    lotLiters.set(lotId, clamp0(prev + delta));
  };

  const setLotLitersAbs = (lotId: string, value: number) => {
    lotLiters.set(lotId, clamp0(value));
  };

  // ------------------------------------------------------------
  // Subtract sources first (vessels)
  // ------------------------------------------------------------
  for (const l of normalizedLines) {
    if (!l.fromVesselId) continue;
    const s = getState(l.fromVesselId);
    const after = num(s.currentLiters) - l.liters;
    const lotId = after <= 1e-9 ? null : s.currentLotId;
    setState(l.fromVesselId, lotId, Math.max(0, after));
  }

  // ------------------------------------------------------------
  // Apply to destinations (blend logic) + liters por lote
  // ------------------------------------------------------------
  for (const [toVesselId, inputs] of byTo.entries()) {
    const dest = getState(toVesselId);

    const destLot = dest.currentLotId;
    const destLiters = num(dest.currentLiters);

    const incoming = inputs.map((l) => ({
      lotId: l.lotId as string,
      liters: l.liters,
    }));

    const incomingLotIds = Array.from(new Set(incoming.map((x) => x.lotId)));
    const totalIncoming = incoming.reduce((s, x) => s + x.liters, 0);

    // capacity check
    const meta = vesselById.get(toVesselId)!;
    const cap = meta.capacityLiters ? Number(meta.capacityLiters) : null;

    if (cap != null && destLiters + totalIncoming > cap + 1e-9) {
      throw conflict("Capacity exceeded for vessel", {
        vesselId: toVesselId,
        capacity: cap,
        current: destLiters,
        incoming: totalIncoming,
      });
    }

    // CASE A: dest empty
    if (!destLot || destLiters <= 1e-9) {
      if (incomingLotIds.length === 1) {
        // vessel toma el mismo lote
        const lotId = incomingLotIds[0];
        setState(toVesselId, lotId, totalIncoming);

        // ✅ liters: ese lote “vive” en ese vessel, entonces suma
        // (si era FILL_INITIAL también entra acá con fromVesselId null)
        addLotLiters(lotId, totalIncoming);
      } else {
        // composite lot: create with nice code
        let newLotId: string | null = null;

        for (let attempt = 0; attempt < 5; attempt++) {
          const code = await nextBlendCode(tx, occurredAt);
          try {
            // ✅ oakAgingMonths del blend: promedio ponderado de componentes
            const lotIds = incoming.map((x) => x.lotId);
            const lots = await tx.wineLot.findMany({
              where: { id: { in: lotIds } },
              select: { id: true, oakAgingMonths: true },
            });

            const agingById = new Map(
              lots.map((x) => [x.id, Number(x.oakAgingMonths ?? 0)]),
            );

            const weighted =
              incoming.reduce((s, it) => {
                const m = agingById.get(it.lotId) ?? 0;
                return s + m * it.liters;
              }, 0) / Math.max(1e-9, totalIncoming);

            const newLot = await tx.wineLot.create({
              data: {
                code,
                name: `Blend ${code}`,
                isComposite: true,
                sourceType: "BLEND" as any,
                isActive: true,
                oakAgingMonths: Math.round(weighted),

                // ✅ liters del blend = contenido total en destino
                liters: dec(totalIncoming),
              },
            });

            newLotId = newLot.id;

            // mantener estado local
            lotLiters.set(newLotId, totalIncoming);

            break;
          } catch (e) {
            if (
              e instanceof Prisma.PrismaClientKnownRequestError &&
              e.code === "P2002"
            ) {
              continue;
            }
            throw e;
          }
        }

        if (!newLotId) throw conflict("Could not allocate blend code (retry)");

        await tx.wineLotComponent.createMany({
          data: incoming.map((x) => ({
            parentLotId: newLotId!,
            childLotId: x.lotId,
            liters: dec(x.liters),
            movementId: movement.id,
          })),
        });

        // vessel toma el blend
        setState(toVesselId, newLotId, totalIncoming);

        // ✅ liters de los lotes de origen: salen de ellos (transferencia hacia blend)
        // Si vos interpretás que los lotes base “pierden” stock cuando se mezclan,
        // esto es correcto (se descuenta por lo que se extrae de cada uno).
        for (const x of incoming) addLotLiters(x.lotId, -x.liters);
      }
      continue;
    }

    // CASE B: dest has a lot and incoming is same lot
    if (incomingLotIds.length === 1 && incomingLotIds[0] === destLot) {
      setState(toVesselId, destLot, destLiters + totalIncoming);

      // ✅ liters: el mismo lote recibe más volumen
      addLotLiters(destLot, totalIncoming);
      continue;
    }

    // Create composite lot that includes previous dest lot + incoming contributions
    let newLotId: string | null = null;

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = await nextBlendCode(tx, occurredAt);
      try {
        const components = [
          { lotId: destLot, liters: destLiters },
          ...incoming,
        ];
        const total = components.reduce((s, it) => s + it.liters, 0);

        // ✅ oakAgingMonths promedio ponderado
        const lotIds = Array.from(new Set(components.map((c) => c.lotId)));
        const lots = await tx.wineLot.findMany({
          where: { id: { in: lotIds } },
          select: { id: true, oakAgingMonths: true },
        });

        const agingById = new Map(
          lots.map((x) => [x.id, Number(x.oakAgingMonths ?? 0)]),
        );

        const weighted =
          components.reduce((s, it) => {
            const m = agingById.get(it.lotId) ?? 0;
            return s + m * it.liters;
          }, 0) / Math.max(1e-9, total);

        const newLot = await tx.wineLot.create({
          data: {
            code,
            name: `Blend ${code}`,
            isComposite: true,
            sourceType: "BLEND" as any,
            isActive: true,
            oakAgingMonths: Math.round(weighted),

            // ✅ liters del nuevo blend = total final en destino
            liters: dec(total),
          },
        });

        newLotId = newLot.id;
        lotLiters.set(newLotId, total);

        break;
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === "P2002"
        ) {
          continue;
        }
        throw e;
      }
    }

    if (!newLotId) throw conflict("Could not allocate blend code (retry)");

    const components = [{ lotId: destLot, liters: destLiters }, ...incoming];

    await tx.wineLotComponent.createMany({
      data: components.map((c) => ({
        parentLotId: newLotId!,
        childLotId: c.lotId,
        liters: dec(c.liters),
        movementId: movement.id,
      })),
    });

    // vessel ahora apunta al nuevo lot
    setState(toVesselId, newLotId, destLiters + totalIncoming);

    // ✅ liters: los componentes “pierden” su volumen porque pasan a ser parte del blend
    // - el destLot pierde destLiters
    // - cada incoming lot pierde su aporte
    addLotLiters(destLot, -destLiters);
    for (const x of incoming) addLotLiters(x.lotId, -x.liters);
  }

  // ------------------------------------------------------------
  // ✅ LITERS: descontar de lotes cuando salen a "null" (ej BOTTLING / salida)
  // y descontar cuando salen de un vessel hacia otro (porque el lote se mueve con el vessel,
  // ya lo manejamos arriba sumando al destino y restando al origen solo en caso de BLEND).
  // Para TRANSFER puro (mismo lot), no hay que tocar liters global (se mueve de vessel a vessel).
  //
  // Regla práctica que usamos:
  // - Si una línea tiene fromVesselId y NO tiene toVesselId => el vino sale del sistema => restar liters
  // - Si una línea NO tiene fromVesselId y tiene toVesselId => entra al sistema => sumar liters (ya cubierto arriba en dest empty)
  // - Si from y to existen:
  //    - Si el destino termina siendo el mismo lot (transfer) => no tocar liters global
  //    - Si termina en BLEND (nuevo lot) => ya restamos a componentes arriba y seteamos liters al nuevo lot
  // ------------------------------------------------------------
  for (const l of normalizedLines) {
    const lotId = l.lotId as string | null;
    if (!lotId) continue;

    const hasFrom = !!l.fromVesselId;
    const hasTo = !!l.toVesselId;

    // salida del sistema
    if (hasFrom && !hasTo) {
      addLotLiters(lotId, -l.liters);
    }

    // entrada al sistema desde afuera (FILL_INITIAL típico)
    // ojo: si entró a vessel NO vacío con lote distinto, eso en tu modelo debería ser BLEND (no FILL_INITIAL).
    if (!hasFrom && hasTo) {
      // si el dest estaba vacío y era lot único, ya sumamos en CASE A (dest empty + single lot).
      // pero si el dest NO estaba vacío y lot coincide (raro), sumaríamos acá: mejor evitar doble.
      // => solo sumamos acá si todavía no se sumó (heurística: no hacemos nada).
    }
  }

  // Persist vessel updates
  for (const [vesselId, s] of state.entries()) {
    await tx.vessel.update({
      where: { id: vesselId },
      data: {
        currentLotId: s.currentLotId,
        currentLiters: s.currentLiters,
      },
    });
  }

  // ✅ persistir liters por lote tocado (solo los que existían al inicio)
  for (const [lotId, liters] of lotLiters.entries()) {
    // si el lote no existía (blend nuevo) ya lo creamos con liters set
    const exists = lotById.has(lotId);
    if (!exists) continue;

    await tx.wineLot.update({
      where: { id: lotId },
      data: { liters: dec(liters) },
    });
  }

  // ✅ aplicar crianza acumulada a los lotes afectados (una vez por lote)
  for (const [lotId, months] of agingDeltaByLotId.entries()) {
    if (months <= 0) continue;
    await tx.wineLot.update({
      where: { id: lotId },
      data: {
        oakAgingMonths: { increment: months },
      },
    });
  }

  // Create MovementLines + agingMonths
  const createdLines = await tx.movementLine.createMany({
    data: normalizedLines.map((l, idx) => ({
      movementId: movement.id,
      liters: dec(l.liters),
      fromVesselId: l.fromVesselId ?? null,
      toVesselId: l.toVesselId ?? null,
      lotId: (l.lotId as string) ?? "",
      finishedGoodBatchId: null,
      agingMonths: lineAgingMonths[idx] ?? 0,
    })),
  });

  const updatedVessels = await tx.vessel.findMany({
    where: { id: { in: vesselIds } },
    include: { currentLot: true, sector: true },
  });

  return {
    movement,
    movementLinesCount: createdLines.count,
    updatedVessels,
  };
}

/**
 * ✅ Wrapper: abre transacción y llama al core.
 * Este se usa desde endpoints "normales" (movements/route.ts).
 */
export async function applyMovement(args: CreateMovementArgs) {
  return prisma.$transaction((tx) => applyMovementTx(tx, args));
}
