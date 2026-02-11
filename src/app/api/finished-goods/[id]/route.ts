import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, badRequest, notFound, prismaErrorToResponse } from "@/lib/http";
import { FinishedGoodUpdateSchema } from "@/lib/validators/finished-good";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);
    const fg = await prisma.finishedGood.findUnique({
      where: { id: params.id },
    });
    if (!fg) return notFound("FinishedGood not found");
    return ok(fg);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);

    const body = await req.json().catch(() => null);
    const parsed = FinishedGoodUpdateSchema.safeParse(body);
    if (!parsed.success)
      return badRequest("Invalid body", parsed.error.flatten());

    const updated = await prisma.finishedGood.update({
      where: { id: params.id },
      data: parsed.data,
    });

    return ok(updated);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);

    // no borrar si ya tiene batches
    const hasBatch = await prisma.finishedGoodBatch.findFirst({
      where: { finishedGoodId: params.id },
      select: { id: true },
    });
    if (hasBatch) return badRequest("Cannot delete: has batches");

    await prisma.finishedGood.delete({ where: { id: params.id } });
    return ok({ deleted: true });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
