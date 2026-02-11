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
} from "@/lib/http";
import {
  VesselCreateSchema,
  VesselListQuerySchema,
} from "@/lib/validators/vessel";
import type { Prisma } from "@/generated/prisma/client";

// ✅ normaliza Decimal | string | number | null => number | null
function toNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  // Prisma Decimal a veces llega como objeto con toString()
  if (typeof v === "object" && v) {
    const anyV = v as any;
    if (typeof anyV.toNumber === "function") {
      const n = anyV.toNumber();
      return Number.isFinite(n) ? n : null;
    }
    if (typeof anyV.toString === "function") {
      const n = Number(anyV.toString());
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR", "READONLY"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const url = new URL(req.url);
    const parsed = VesselListQuerySchema.safeParse({
      q: url.searchParams.get("q") ?? undefined,
      type: url.searchParams.get("type") ?? undefined,
      sectorId: url.searchParams.get("sectorId") ?? undefined,
      isActive: url.searchParams.get("isActive") ?? undefined,
      take: url.searchParams.get("take") ?? undefined,
      skip: url.searchParams.get("skip") ?? undefined,
    });

    if (!parsed.success) {
      return badRequest("Invalid query params", parsed.error.flatten());
    }

    const { q, type, sectorId, isActive, take = 50, skip = 0 } = parsed.data;

    const where: Prisma.VesselWhereInput = {
      ...(type ? { type } : {}),
      ...(sectorId ? { sectorId } : {}),
      ...(typeof isActive === "string"
        ? { isActive: isActive === "true" }
        : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { code: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    const [itemsRaw, total] = await Promise.all([
      prisma.vessel.findMany({
        where,
        orderBy: [{ type: "asc" }, { name: "asc" }],
        take,
        skip,
        include: { sector: true, currentLot: true },
      }),
      prisma.vessel.count({ where }),
    ]);

    // ✅ IMPORTANT: normalizar Decimals a number para el frontend
    const items = itemsRaw.map((v) => ({
      ...v,
      capacityLiters: toNumberOrNull(v.capacityLiters),
      currentLiters: toNumberOrNull(v.currentLiters),
      // si currentLot tiene decimales, acá también podrías normalizar
    }));

    return ok({ items, total, take, skip });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const body = await req.json().catch(() => null);
    const parsed = VesselCreateSchema.safeParse(body);

    if (!parsed.success) {
      return badRequest("Invalid body", parsed.error.flatten());
    }

    const data = parsed.data;

    // DB: code es NOT NULL
    if (!data.code) return badRequest("code is required");

    // Validación: si viene sectorId, que exista
    if (data.sectorId) {
      const sector = await prisma.sector.findUnique({
        where: { id: data.sectorId },
        select: { id: true },
      });
      if (!sector) return badRequest("Invalid sectorId");
    }

    const createdVesselRaw = await prisma.vessel.create({
      data: {
        name: data.name,
        code: data.code,
        type: data.type,
        capacityLiters: data.capacityLiters ?? null,
        isActive: data.isActive ?? true,

        // CREATE: scalar FK
        sectorId: data.sectorId ?? null,

        // estado inicial
        currentLotId: null,
        currentLiters: "0",
      },
      include: { sector: true, currentLot: true },
    });

    // ✅ opcional (pero consistente): devolver ya normalizado
    const createdVessel = {
      ...createdVesselRaw,
      capacityLiters: toNumberOrNull(createdVesselRaw.capacityLiters),
      currentLiters: toNumberOrNull(createdVesselRaw.currentLiters),
    };

    return created(createdVessel);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
