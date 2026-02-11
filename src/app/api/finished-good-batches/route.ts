import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, badRequest, prismaErrorToResponse } from "@/lib/http";
import { FinishedGoodBatchListQuerySchema } from "@/lib/validators/finished-good-batch-read";

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth(req);

    const url = new URL(req.url);
    const parsed = FinishedGoodBatchListQuerySchema.safeParse({
      finishedGoodId: url.searchParams.get("finishedGoodId") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      take: url.searchParams.get("take") ?? undefined,
      skip: url.searchParams.get("skip") ?? undefined,
    });

    if (!parsed.success)
      return badRequest("Invalid query params", parsed.error.flatten());

    const { finishedGoodId, q, from, to, take = 50, skip = 0 } = parsed.data;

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
      ...(q
        ? {
            OR: [
              { code: { contains: q, mode: "insensitive" as const } },
              {
                finishedGood: {
                  OR: [
                    { sku: { contains: q, mode: "insensitive" as const } },
                    { name: { contains: q, mode: "insensitive" as const } },
                  ],
                },
              },
            ],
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
          finishedGood: true,
          stock: true,
        },
      }),
      prisma.finishedGoodBatch.count({ where }),
    ]);

    return ok({ items, total, take, skip });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
