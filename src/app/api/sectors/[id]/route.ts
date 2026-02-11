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
import { SectorUpdateSchema } from "@/lib/validators/sector";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR", "READONLY"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const sector = await prisma.sector.findUnique({
      where: { id: params.id },
    });

    if (!sector) return notFound("Sector not found");
    return ok(sector);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const body = await req.json().catch(() => null);
    const parsed = SectorUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return badRequest("Invalid body", parsed.error.flatten());
    }

    const data = parsed.data;

    // ✅ DB: code NOT NULL => si viene, no puede ser null/"".
    if (data.code === null) {
      return badRequest("code cannot be null");
    }

    const updated = await prisma.sector.update({
      where: { id: params.id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.code !== undefined ? { code: data.code } : {}),
        ...(data.description !== undefined
          ? { description: data.description ?? null }
          : {}),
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

    await prisma.sector.delete({ where: { id: params.id } });

    return ok({ deleted: true });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
