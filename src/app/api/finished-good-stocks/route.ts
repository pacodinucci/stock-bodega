import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, badRequest, notFound, prismaErrorToResponse } from "@/lib/http";
import { FinishedGoodStockPatchSchema } from "@/lib/validators/finished-good-stock";

type Params = { params: { batchId: string } };

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);

    const body = await req.json().catch(() => null);
    const parsed = FinishedGoodStockPatchSchema.safeParse(body);
    if (!parsed.success)
      return badRequest("Invalid body", parsed.error.flatten());

    const stock = await prisma.finishedGoodStock.findUnique({
      where: { batchId: params.batchId },
    });
    if (!stock) return notFound("Stock not found for batchId");

    const data = parsed.data;

    const updated = await prisma.finishedGoodStock.update({
      where: { batchId: params.batchId },
      data: {
        ...(data.bottlesAvailable !== undefined
          ? { bottlesAvailable: data.bottlesAvailable }
          : {}),
        ...(data.boxesAvailable !== undefined
          ? { boxesAvailable: data.boxesAvailable }
          : {}),
        // reason: por ahora no lo persistimos (si querés auditoría, agregamos StockAdjustment)
      },
    });

    return ok(updated);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
