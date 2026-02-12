// src/app/api/bottling/[id]/route.ts
import { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, notFound, prismaErrorToResponse } from "@/lib/http";
import prisma from "@/lib/db";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);

    const batch = await prisma.finishedGoodBatch.findUnique({
      where: { id: params.id },
      include: {
        finishedGood: true,
        stock: true,
        movementLines: {
          include: {
            lot: { select: { id: true, code: true, name: true } },
            fromVessel: {
              select: { id: true, name: true, code: true, type: true },
            },
            movement: {
              select: {
                id: true,
                type: true,
                occurredAt: true,
                reference: true,
                notes: true,
              },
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
