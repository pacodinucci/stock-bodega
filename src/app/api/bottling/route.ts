// src/app/api/bottling/route.ts
import { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, created, badRequest, prismaErrorToResponse } from "@/lib/http";
import prisma from "@/lib/db";

import { BottlingCreateSchema } from "@/lib/validators/bottling";
import { BottlingListQuerySchema } from "@/lib/validators/bottling-read";
import { applyBottling } from "@/lib/services/bottling";

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth(req);

    const body = await req.json().catch(() => null);
    const parsed = BottlingCreateSchema.safeParse(body);
    if (!parsed.success)
      return badRequest("Invalid body", parsed.error.flatten());

    const result = await applyBottling(parsed.data);
    return created(result);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth(req);

    const url = new URL(req.url);
    const parsed = BottlingListQuerySchema.safeParse({
      finishedGoodId: url.searchParams.get("finishedGoodId") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      take: url.searchParams.get("take") ?? undefined,
      skip: url.searchParams.get("skip") ?? undefined,
    });

    if (!parsed.success)
      return badRequest("Invalid query params", parsed.error.flatten());

    const { finishedGoodId, from, to, take, skip } = parsed.data;

    const where: any = {
      ...(finishedGoodId ? { finishedGoodId } : {}),
      ...(from || to
        ? {
            bottledAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.finishedGoodBatch.findMany({
        where,
        orderBy: { bottledAt: "desc" },
        take,
        skip,
        include: {
          finishedGood: {
            select: { id: true, sku: true, name: true, mlPerBottle: true },
          },
          stock: true,
          movementLines: {
            take: 10,
            include: {
              lot: { select: { id: true, code: true, name: true } },
              fromVessel: {
                select: { id: true, name: true, code: true, type: true },
              },
              movement: {
                select: {
                  id: true,
                  occurredAt: true,
                  reference: true,
                  type: true,
                },
              },
            },
            orderBy: { id: "asc" },
          },
        },
      }),
      prisma.finishedGoodBatch.count({ where }),
    ]);

    return ok({ items, total, take, skip });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
