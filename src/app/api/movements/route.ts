// src/app/api/movements/route.ts
import { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, created, badRequest, prismaErrorToResponse } from "@/lib/http";
import { MovementCreateSchema } from "@/lib/validators/movement";
import { applyMovement } from "@/lib/services/movements";
import prisma from "@/lib/db";
import { MovementListQuerySchema } from "@/lib/validators/movement-read";

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth(req);

    const body = await req.json().catch(() => null);
    const parsed = MovementCreateSchema.safeParse(body);
    if (!parsed.success)
      return badRequest("Invalid body", parsed.error.flatten());

    const result = await applyMovement(parsed.data);

    return created(result);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth(req);

    const url = new URL(req.url);
    const parsed = MovementListQuerySchema.safeParse({
      type: url.searchParams.get("type") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      vesselId: url.searchParams.get("vesselId") ?? undefined,
      take: url.searchParams.get("take") ?? undefined,
      skip: url.searchParams.get("skip") ?? undefined,
    });

    if (!parsed.success)
      return badRequest("Invalid query params", parsed.error.flatten());

    const { type, from, to, vesselId, take = 50, skip = 0 } = parsed.data;

    const where: any = {
      ...(type ? { type } : {}),
      ...(from || to
        ? {
            occurredAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
      ...(vesselId
        ? {
            lines: {
              some: {
                OR: [{ fromVesselId: vesselId }, { toVesselId: vesselId }],
              },
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.movement.findMany({
        where,
        orderBy: { occurredAt: "desc" },
        take,
        skip,
        include: {
          lines: {
            take: 20, // preview
            include: {
              lot: { select: { id: true, code: true, name: true } },
              fromVessel: {
                select: { id: true, name: true, code: true, type: true },
              },
              toVessel: {
                select: { id: true, name: true, code: true, type: true },
              },
            },
            // ✅ nuevo: devolver agingMonths en el listado
            // (Prisma lo devuelve por default, pero lo dejamos explícito para claridad/auditoría)
            orderBy: { id: "asc" },
          },
          components: {
            take: 20, // preview
            include: {
              childLot: { select: { id: true, code: true, name: true } },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      }),
      prisma.movement.count({ where }),
    ]);

    // Nota: no hace falta mapear. Si querés forzar number para decimal:
    // podés hacerlo acá, pero lo ideal es normalizar en el service/DTO.
    return ok({ items, total, take, skip });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
