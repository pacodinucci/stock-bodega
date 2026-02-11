import prisma from "../db";
import { badRequest } from "@/lib/http";

type LotLite = {
  id: string;
  code: string;
  name: string | null;
  vintage: number | null;
  varietal: string | null;
};

export type FlatCompositionNode = {
  lot: LotLite;
  ratio: number; // suma = 1 (aprox)
};

/**
 * Composición plana de un WineLot.
 * - Si NO tiene componentes: [{ lot, ratio: 1 }]
 * - Si tiene componentes: resuelve recursivamente y devuelve lotes base con ratios normalizados
 */
export async function getFlatCompositionForLot(
  lotId: string,
): Promise<FlatCompositionNode[]> {
  // Traer lote base info (para caso simple)
  const lot = await prisma.wineLot.findUnique({
    where: { id: lotId },
    select: {
      id: true,
      code: true,
      name: true,
      vintage: true,
      varietal: true,
    },
  });

  if (!lot) throw badRequest("WineLot not found", { lotId });

  // Si tiene componentes como parent, es compuesto. (Fuente de verdad)
  const hasComponents = await prisma.wineLotComponent.findFirst({
    where: { parentLotId: lotId },
    select: { id: true },
  });

  if (!hasComponents) {
    return [
      {
        lot: {
          id: lot.id,
          code: lot.code,
          name: lot.name ?? null,
          vintage: lot.vintage ?? null,
          varietal: lot.varietal ?? null,
        },
        ratio: 1,
      },
    ];
  }

  // Resolución recursiva
  const acc = new Map<string, { lot: LotLite; ratio: number }>();
  const visiting = new Set<string>(); // evita loops

  await resolveLot(lotId, 1, acc, visiting);

  // Normalizar (por seguridad numérica)
  const total = Array.from(acc.values()).reduce((s, n) => s + n.ratio, 0);

  if (total <= 0) {
    throw badRequest("Invalid composition: total ratio is 0", { lotId });
  }

  return Array.from(acc.values())
    .map((n) => ({
      lot: n.lot,
      ratio: Number((n.ratio / total).toFixed(6)),
    }))
    .sort((a, b) => b.ratio - a.ratio);
}

async function resolveLot(
  parentLotId: string,
  parentRatio: number,
  acc: Map<string, { lot: LotLite; ratio: number }>,
  visiting: Set<string>,
) {
  if (visiting.has(parentLotId)) {
    // ciclo => datos corruptos
    throw badRequest("Composition cycle detected", { lotId: parentLotId });
  }
  visiting.add(parentLotId);

  const comps = await prisma.wineLotComponent.findMany({
    where: { parentLotId },
    include: {
      childLot: {
        select: {
          id: true,
          code: true,
          name: true,
          vintage: true,
          varietal: true,
        },
      },
    },
  });

  if (comps.length === 0) {
    // Si llegamos acá, el parent era "compuesto" por referencia pero no tiene comps => inconsistente
    throw badRequest("Composite lot without components", { parentLotId });
  }

  const totalLiters = comps.reduce((s, c) => s + Number(c.liters), 0);
  if (totalLiters <= 0) {
    throw badRequest("Invalid components liters: totalLiters <= 0", {
      parentLotId,
    });
  }

  for (const c of comps) {
    const childRatio = (Number(c.liters) / totalLiters) * parentRatio;

    // Un child es "base" si NO tiene componentes como parent
    const childHasComponents = await prisma.wineLotComponent.findFirst({
      where: { parentLotId: c.childLot.id },
      select: { id: true },
    });

    if (!childHasComponents) {
      const child: LotLite = {
        id: c.childLot.id,
        code: c.childLot.code,
        name: c.childLot.name ?? null,
        vintage: c.childLot.vintage ?? null,
        varietal: c.childLot.varietal ?? null,
      };

      const prev = acc.get(child.id);
      if (prev) prev.ratio += childRatio;
      else acc.set(child.id, { lot: child, ratio: childRatio });
    } else {
      await resolveLot(c.childLot.id, childRatio, acc, visiting);
    }
  }

  visiting.delete(parentLotId);
}
