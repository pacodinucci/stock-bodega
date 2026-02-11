import { NextRequest } from "next/server";
import prisma from "@/lib/db";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, notFound, prismaErrorToResponse } from "@/lib/http";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);

    const batch = await prisma.finishedGoodBatch.findUnique({
      where: { id: params.id },
      include: {
        finishedGood: true,
        stock: true,
        // útil para trazabilidad: movimientos asociados
        movementLines: {
          include: {
            movement: true,
            lot: { select: { id: true, code: true, name: true } },
            fromVessel: {
              select: { id: true, name: true, code: true, type: true },
            },
          },
          orderBy: { id: "asc" },
        },
      },
    });

    if (!batch) return notFound("Batch not found");
    return ok(batch);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
