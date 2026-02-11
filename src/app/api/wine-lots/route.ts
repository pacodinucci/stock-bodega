// src/app/api/wine-lots/route.ts
import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { requireApiRole } from "@/lib/auth-utils";
import {
  ok,
  created,
  badRequest,
  prismaErrorToResponse,
  unauthorized,
  forbidden,
  conflict,
} from "@/lib/http";
import {
  WineLotCreateSchema,
  WineLotListQuerySchema,
} from "@/lib/validators/wine-lot";
import { Prisma } from "@/generated/prisma/client";

// ✅ usamos la lógica central (vessel updates, blends, crianza, etc.)
import { applyMovementTx } from "@/lib/services/movements";

function dec(n: number) {
  return new Prisma.Decimal(n);
}

function num(d: Prisma.Decimal | number | null | undefined) {
  if (d == null) return 0;
  return typeof d === "number" ? d : Number(d);
}

export async function GET(req: NextRequest) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR", "READONLY"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const url = new URL(req.url);
    const parsed = WineLotListQuerySchema.safeParse({
      q: url.searchParams.get("q") ?? undefined,
      vintage: url.searchParams.get("vintage") ?? undefined,
      isComposite: url.searchParams.get("isComposite") ?? undefined,
      isActive: url.searchParams.get("isActive") ?? undefined,
      sourceType: url.searchParams.get("sourceType") ?? undefined,
      take: url.searchParams.get("take") ?? undefined,
      skip: url.searchParams.get("skip") ?? undefined,
    });

    if (!parsed.success) {
      return badRequest("Invalid query params", parsed.error.flatten());
    }

    const { q, vintage, isComposite, isActive, sourceType } = parsed.data;
    const take = parsed.data.take ?? 50;
    const skip = parsed.data.skip ?? 0;

    const where: Prisma.WineLotWhereInput = {
      ...(vintage !== undefined ? { vintage } : {}),

      ...(typeof isComposite === "string"
        ? { isComposite: isComposite === "true" }
        : {}),

      ...(typeof isActive === "string"
        ? { isActive: isActive === "true" }
        : {}),

      ...(sourceType ? { sourceType } : {}),

      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: "insensitive" } },
              { name: { contains: q, mode: "insensitive" } },
              { varietal: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.wineLot.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
        select: {
          id: true,
          code: true,
          name: true,
          vintage: true,
          varietal: true,
          notes: true,

          isComposite: true,
          isActive: true,
          sourceType: true,

          oakAgingMonths: true,
          liters: true,

          endedAt: true,
          createdAt: true,
          updatedAt: true,

          // ubicación actual (por modelo: vessels con currentLotId = lot.id)
          vesselsCurrent: {
            take: 1,
            select: {
              id: true,
              code: true,
              name: true,
              type: true,
              currentLiters: true,
              isActive: true,
              sector: { select: { id: true, code: true, name: true } },
            },
          },
        },
      }),
      prisma.wineLot.count({ where }),
    ]);

    const mapped = items.map((lot) => {
      const v = lot.vesselsCurrent?.[0] ?? null;

      return {
        id: lot.id,
        code: lot.code,
        name: lot.name,
        vintage: lot.vintage,
        varietal: lot.varietal,
        notes: lot.notes,

        isComposite: lot.isComposite,
        isActive: lot.isActive,
        sourceType: lot.sourceType,
        oakAgingMonths: Number(lot.oakAgingMonths ?? 0),

        // ✅ litros del lote (stock contable)
        liters: Number(lot.liters ?? 0),

        endedAt: lot.endedAt,
        createdAt: lot.createdAt,
        updatedAt: lot.updatedAt,

        // ✅ ubicación
        currentVesselId: v?.id ?? null,
        currentVessel: v
          ? {
              id: v.id,
              code: v.code,
              name: v.name,
              type: v.type,
              isActive: v.isActive,
              sector: v.sector,
            }
          : null,

        // litros en esa vasija (si está ubicado)
        currentLiters: v ? Number(v.currentLiters ?? 0) : null,
      };
    });

    return ok({ items: mapped, total, take, skip });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const body = await req.json().catch(() => null);
    const parsed = WineLotCreateSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Invalid body", parsed.error.flatten());
    }

    const data = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      // ✅ 1) Crear lote con litros del payload (stock contable del lote)
      const lot = await tx.wineLot.create({
        data: {
          code: data.code.trim(),
          name: data.name.trim(),
          vintage: data.vintage,
          varietal: data.varietal.trim(),
          notes: data.notes ?? null,

          isActive: data.isActive ?? true,
          isComposite: false,

          sourceType: data.sourceType,
          oakAgingMonths: data.oakAgingMonths ?? 0,

          // ✅ CLAVE: guardar litros del lote
          liters: dec(data.liters),
        },
      });

      // 2) Si no hay ubicación inicial, terminamos acá
      if (!data.initialFill) {
        return {
          lot,
          movement: null as any,
          updatedVessel: null as any,
        };
      }

      const { toVesselId, liters, occurredAt, reference, notes } =
        data.initialFill;

      // 3) Validar vessel destino (y exigir vacío)
      const vessel = await tx.vessel.findUnique({
        where: { id: toVesselId },
        select: {
          id: true,
          isActive: true,
          capacityLiters: true,
          currentLiters: true,
          currentLotId: true,
        },
      });

      if (!vessel) {
        throw badRequest("toVesselId not found", { toVesselId });
      }
      if (!vessel.isActive) {
        throw badRequest("Destination vessel is not active", { toVesselId });
      }

      const currentLiters = num(vessel.currentLiters);
      const cap = vessel.capacityLiters ? Number(vessel.capacityLiters) : null;

      if (cap != null && currentLiters + liters > cap + 1e-9) {
        throw conflict("Capacity exceeded for vessel", {
          vesselId: toVesselId,
          capacity: cap,
          current: currentLiters,
          incoming: liters,
        });
      }

      if (vessel.currentLotId || currentLiters > 1e-9) {
        throw conflict(
          "Initial fill requires an empty vessel (no current lot and 0 liters).",
          {
            vesselId: toVesselId,
            currentLotId: vessel.currentLotId,
            currentLiters,
          },
        );
      }

      // 4) Aplicar movimiento inicial (esto setea Vessel.currentLotId/currentLiters)
      const movementResult = await applyMovementTx(tx, {
        type: "FILL_INITIAL",
        occurredAt,
        reference: reference ?? null,
        notes: notes ?? null,
        lines: [
          {
            liters,
            fromVesselId: null,
            toVesselId,
            lotId: lot.id,
          },
        ],
      });

      const updatedLot = await tx.wineLot.findUnique({
        where: { id: lot.id },
      });

      const updatedVessel = movementResult.updatedVessels.find(
        (v) => v.id === toVesselId,
      );

      return {
        lot: updatedLot ?? lot,
        movement: movementResult.movement,
        updatedVessel: updatedVessel ?? null,
      };
    });

    return created(result);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
