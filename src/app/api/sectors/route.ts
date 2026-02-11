// ✅ src/app/api/sectors/route.ts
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
  SectorCreateSchema,
  SectorListQuerySchema,
} from "@/lib/validators/sector";
import type { Prisma } from "@/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR", "READONLY"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const url = new URL(req.url);
    const parsed = SectorListQuerySchema.safeParse({
      q: url.searchParams.get("q") ?? undefined,
      isActive: url.searchParams.get("isActive") ?? undefined,
      take: url.searchParams.get("take") ?? undefined,
      skip: url.searchParams.get("skip") ?? undefined,
    });

    if (!parsed.success) {
      return badRequest("Invalid query params", parsed.error.flatten());
    }

    const { q, isActive, take = 50, skip = 0 } = parsed.data;

    const where: Prisma.SectorWhereInput = {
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

    const [items, total] = await Promise.all([
      prisma.sector.findMany({
        where,
        orderBy: { name: "asc" },
        take,
        skip,
      }),
      prisma.sector.count({ where }),
    ]);

    // ✅ IMPORTANTE: front espera { success:true, data:{items...} }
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

    // ✅ Debug (temporal): confirma que llegue code
    // console.log("POST /api/sectors body:", body);

    const parsed = SectorCreateSchema.safeParse(body);

    if (!parsed.success) {
      return badRequest("Invalid body", parsed.error.flatten());
    }

    const data = parsed.data;

    // ✅ DB: sector.code NOT NULL. (redundante si zod lo exige, pero ok)
    if (!data.code) {
      return badRequest("code is required");
    }

    const createdSector = await prisma.sector.create({
      data: {
        name: data.name,
        code: data.code,
        description: data.description ?? null,
        isActive: data.isActive ?? true,
      },
    });

    // ✅ front usa payload.data
    return created(createdSector);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
