import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { requireApiRole } from "@/lib/auth-utils";
import {
  ok,
  notFound,
  prismaErrorToResponse,
  unauthorized,
  forbidden,
} from "@/lib/http";

type Params = { params: { id: string } };

// lotId -> ratio (número para respuesta)
type Flat = Record<string, number>;

async function flattenLot(
  lotId: string,
  factor: number,
  acc: Flat,
  visited: Set<string>,
): Promise<void> {
  // protección contra ciclos (data corrupta)
  if (visited.has(lotId)) return;
  visited.add(lotId);

  const comps = await prisma.wineLotComponent.findMany({
    where: { parentLotId: lotId },
    select: { childLotId: true, liters: true },
  });

  // si no tiene componentes, es lote base
  if (comps.length === 0) {
    acc[lotId] = (acc[lotId] ?? 0) + factor;
    visited.delete(lotId);
    return;
  }

  const total = comps.reduce((s, c) => s + Number(c.liters), 0);
  if (total <= 0) {
    // no distribuimos si la composición está inválida
    visited.delete(lotId);
    return;
  }

  for (const c of comps) {
    const portion = (Number(c.liters) / total) * factor;
    await flattenLot(c.childLotId, portion, acc, visited);
  }

  visited.delete(lotId);
}

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR", "READONLY"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const lot = await prisma.wineLot.findUnique({
      where: { id: params.id },
      select: { id: true, code: true, isComposite: true },
    });

    if (!lot) return notFound("WineLot not found");

    const direct = await prisma.wineLotComponent.findMany({
      where: { parentLotId: params.id },
      orderBy: { createdAt: "asc" },
      include: {
        childLot: { select: { id: true, code: true, name: true } },
        movement: { select: { id: true, type: true, occurredAt: true } },
      },
    });

    // Flatten (composición final en términos de lotes base)
    const flat: Flat = {};

    if (direct.length === 0) {
      // lote base: composición es él mismo (100%)
      flat[params.id] = 1;
    } else {
      // devolvemos proporciones (suman ~1) usando factor total = 1
      await flattenLot(params.id, 1, flat, new Set<string>());
    }

    const flatIds = Object.keys(flat);

    const flatLots = flatIds.length
      ? await prisma.wineLot.findMany({
          where: { id: { in: flatIds } },
          select: {
            id: true,
            code: true,
            name: true,
            vintage: true,
            varietal: true,
            // ✅ nuevo: crianza acumulada
            oakAgingMonths: true,
          },
        })
      : [];

    const flatItems = flatLots
      .map((l) => ({
        lot: {
          id: l.id,
          code: l.code,
          name: l.name,
          vintage: l.vintage,
          varietal: l.varietal,
          oakAgingMonths: Number(l.oakAgingMonths),
        },
        ratio: flat[l.id] ?? 0,
      }))
      .sort((a, b) => b.ratio - a.ratio);

    // ✅ nuevo: crianza equivalente ponderada (meses)
    // si es lote base => ratio 1 => devuelve su oakAgingMonths
    const flatCompositionOakAgingMonths = flatItems.reduce((sum, it) => {
      const months = it.lot.oakAgingMonths ?? 0;
      const ratio = it.ratio ?? 0;
      return sum + months * ratio;
    }, 0);

    return ok({
      lot,
      directComponents: direct.map((c) => ({
        id: c.id,
        childLot: c.childLot,
        liters: Number(c.liters),
        movement: c.movement,
        createdAt: c.createdAt,
      })),
      flatComposition: flatItems,
      flatCompositionOakAgingMonths,
    });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
