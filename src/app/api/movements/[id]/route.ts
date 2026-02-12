// src/app/api/movements/[id]/route.ts
import { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, notFound, prismaErrorToResponse } from "@/lib/http";
import prisma from "@/lib/db";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);

    const movement = await prisma.movement.findUnique({
      where: { id: params.id },
      include: {
        lines: {
          include: {
            lot: { select: { id: true, code: true, name: true } },
            fromVessel: {
              select: { id: true, name: true, code: true, type: true },
            },
            toVessel: {
              select: { id: true, name: true, code: true, type: true },
            },
          },
          orderBy: { id: "asc" },
        },
        components: {
          include: {
            parentLot: { select: { id: true, code: true, name: true } },
            childLot: { select: { id: true, code: true, name: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!movement) return notFound("Movement not found");
    return ok(movement);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
