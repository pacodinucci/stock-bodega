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
import { WineLotUpdateSchema } from "@/lib/validators/wine-lot";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR", "READONLY"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const lot = await prisma.wineLot.findUnique({
      where: { id: params.id },
      include: {
        componentsAsParent: {
          orderBy: { createdAt: "asc" },
          include: { childLot: true, movement: true },
        },
        componentsAsChild: {
          orderBy: { createdAt: "asc" },
          include: { parentLot: true, movement: true },
        },
      },
    });

    if (!lot) return notFound("WineLot not found");
    return ok(lot);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const body = await req.json().catch(() => null);

    // ✅ hard safety: campos que NO se pueden tocar por CRUD
    if (body && typeof body === "object") {
      const forbiddenKeys = [
        "code",
        "vintage",
        "varietal",
        "sourceType",
        "oakAgingMonths",
        "endedAt",
        "isComposite",
      ];

      for (const k of forbiddenKeys) {
        if (k in (body as any)) {
          return badRequest(`${k} cannot be changed via CRUD`);
        }
      }
    }

    const parsed = WineLotUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return badRequest("Invalid body", parsed.error.flatten());
    }

    const data = parsed.data;

    const exists = await prisma.wineLot.findUnique({
      where: { id: params.id },
      select: { id: true },
    });
    if (!exists) return notFound("WineLot not found");

    const updated = await prisma.wineLot.update({
      where: { id: params.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.notes !== undefined ? { notes: data.notes ?? null } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      },
    });

    return ok(updated);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const lot = await prisma.wineLot.findUnique({
      where: { id: params.id },
      select: { id: true },
    });
    if (!lot) return notFound("WineLot not found");

    // 1) no borrar si está asignado a un vessel
    const inUseVessel = await prisma.vessel.findFirst({
      where: { currentLotId: params.id },
      select: { id: true },
    });
    if (inUseVessel) {
      return badRequest(
        "Cannot delete this WineLot because it is currently assigned to a vessel.",
      );
    }

    // 2) no borrar si tiene composición (parent o child)
    const [hasAsParent, hasAsChild] = await Promise.all([
      prisma.wineLotComponent.findFirst({
        where: { parentLotId: params.id },
        select: { id: true },
      }),
      prisma.wineLotComponent.findFirst({
        where: { childLotId: params.id },
        select: { id: true },
      }),
    ]);

    if (hasAsParent || hasAsChild) {
      return badRequest(
        "Cannot delete this WineLot because it has composition history (components).",
      );
    }

    // 3) no borrar si está referenciado en movimientos (FK RESTRICT)
    const usedInMovements = await prisma.movementLine.findFirst({
      where: { lotId: params.id },
      select: { id: true },
    });
    if (usedInMovements) {
      return badRequest(
        "Cannot delete this WineLot because it is referenced by movement history.",
      );
    }

    await prisma.wineLot.delete({ where: { id: params.id } });
    return ok({ deleted: true });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
