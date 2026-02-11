import { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth-utils";
import { created, badRequest, prismaErrorToResponse } from "@/lib/http";
import prisma from "@/lib/db";
import {
  StockAdjustmentCreateSchema,
  StockAdjustmentListQuerySchema,
} from "@/lib/validators/stock-adjustment";
import { applyStockAdjustment } from "@/lib/services/stock-adjustments";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);

    const url = new URL(req.url);
    const parsed = StockAdjustmentListQuerySchema.safeParse({
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      take: url.searchParams.get("take") ?? undefined,
      skip: url.searchParams.get("skip") ?? undefined,
    });

    if (!parsed.success)
      return badRequest("Invalid query params", parsed.error.flatten());

    const { from, to, take = 50, skip = 0 } = parsed.data;

    const where: any = {
      batchId: params.id,
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.stockAdjustment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        skip,
      }),
      prisma.stockAdjustment.count({ where }),
    ]);

    return created({ items, total, take, skip });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const session = await requireApiAuth(req);

    const body = await req.json().catch(() => null);
    const parsed = StockAdjustmentCreateSchema.safeParse(body);
    if (!parsed.success)
      return badRequest("Invalid body", parsed.error.flatten());

    const data = parsed.data;

    const result = await applyStockAdjustment({
      batchId: params.id,
      userId: session.user.id,
      mode: data.mode,
      newBottles: data.newBottles,
      newBoxes: data.newBoxes ?? null,
      deltaBottles: data.deltaBottles,
      deltaBoxes: data.deltaBoxes ?? null,
      reason: data.reason ?? null,
    });

    return created(result);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
