import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { requireApiRole } from "@/lib/auth-utils";
import {
  ok,
  badRequest,
  notFound,
  prismaErrorToResponse,
  unauthorized,
  forbidden,
} from "@/lib/http";
import { VesselUpdateSchema } from "@/lib/validators/vessel";

// ✅ normaliza Decimal | string | number | null => number | null
function toNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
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

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR", "READONLY"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const vesselRaw = await prisma.vessel.findUnique({
      where: { id: params.id },
      include: { sector: true, currentLot: true },
    });

    if (!vesselRaw) return notFound("Vessel not found");

    const vessel = {
      ...vesselRaw,
      capacityLiters: toNumberOrNull(vesselRaw.capacityLiters),
      currentLiters: toNumberOrNull(vesselRaw.currentLiters),
    };

    return ok(vessel);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const body = await req.json().catch(() => null);
    const parsed = VesselUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Invalid body", parsed.error.flatten());
    }

    const data = parsed.data;

    // validar existencia + currentLiters para regla de capacity
    const existing = await prisma.vessel.findUnique({
      where: { id: params.id },
      select: { currentLiters: true },
    });
    if (!existing) return notFound("Vessel not found");

    // validar sector si viene (connect/disconnect)
    if (data.sectorId !== undefined && data.sectorId !== null) {
      const sectorExists = await prisma.sector.findUnique({
        where: { id: data.sectorId },
        select: { id: true },
      });
      if (!sectorExists) return badRequest("Invalid sectorId");
    }

    // regla: capacity >= currentLiters
    if (data.capacityLiters != null) {
      if (Number(data.capacityLiters) < Number(existing.currentLiters)) {
        return badRequest("capacityLiters cannot be less than currentLiters");
      }
    }

    const updatedRaw = await prisma.vessel.update({
      where: { id: params.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.code !== undefined ? { code: data.code } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.capacityLiters !== undefined
          ? { capacityLiters: data.capacityLiters ?? null }
          : {}),

        ...(data.sectorId !== undefined
          ? data.sectorId === null
            ? { sector: { disconnect: true } }
            : { sector: { connect: { id: data.sectorId } } }
          : {}),

        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
      include: { sector: true, currentLot: true },
    });

    const updated = {
      ...updatedRaw,
      capacityLiters: toNumberOrNull(updatedRaw.capacityLiters),
      currentLiters: toNumberOrNull(updatedRaw.currentLiters),
    };

    return ok(updated);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const vessel = await prisma.vessel.findUnique({
      where: { id: params.id },
      select: { currentLiters: true },
    });
    if (!vessel) return notFound("Vessel not found");

    if (Number(vessel.currentLiters) > 0) {
      return badRequest(
        "Cannot delete a vessel that contains wine. Set isActive=false instead.",
      );
    }

    await prisma.vessel.delete({ where: { id: params.id } });
    return ok({ deleted: true });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
