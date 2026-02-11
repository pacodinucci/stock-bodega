import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, created, badRequest, prismaErrorToResponse } from "@/lib/http";
import {
  FinishedGoodCreateSchema,
  FinishedGoodListQuerySchema,
} from "@/lib/validators/finished-good";

export async function GET(req: NextRequest) {
  try {
    await requireApiAuth(req);

    const url = new URL(req.url);
    const parsed = FinishedGoodListQuerySchema.safeParse({
      q: url.searchParams.get("q") ?? undefined,
      take: url.searchParams.get("take") ?? undefined,
      skip: url.searchParams.get("skip") ?? undefined,
    });

    if (!parsed.success)
      return badRequest("Invalid query params", parsed.error.flatten());

    const { q, take = 50, skip = 0 } = parsed.data;

    const where: any = q
      ? {
          OR: [
            { sku: { contains: q, mode: "insensitive" as const } },
            { name: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      prisma.finishedGood.findMany({
        where,
        orderBy: { name: "asc" },
        take,
        skip,
      }),
      prisma.finishedGood.count({ where }),
    ]);

    return ok({ items, total, take, skip });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth(req);

    const body = await req.json().catch(() => null);
    const parsed = FinishedGoodCreateSchema.safeParse(body);
    if (!parsed.success)
      return badRequest("Invalid body", parsed.error.flatten());

    const fg = await prisma.finishedGood.create({ data: parsed.data });
    return created(fg);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
