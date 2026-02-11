import { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth-utils";
import { ok, notFound, prismaErrorToResponse } from "@/lib/http";
import prisma from "@/lib/db";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    await requireApiAuth(req);

    const vessel = await prisma.vessel.findUnique({
      where: { id: params.id },
      select: { id: true, name: true, code: true, type: true },
    });

    if (!vessel) return notFound("Vessel not found");

    const movements = await prisma.movement.findMany({
      where: {
        lines: {
          some: {
            OR: [{ fromVesselId: params.id }, { toVesselId: params.id }],
          },
        },
      },
      orderBy: { occurredAt: "desc" },
      take: 100,
      include: {
        lines: {
          where: {
            OR: [{ fromVesselId: params.id }, { toVesselId: params.id }],
          },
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
      },
    });

    return ok({ vessel, movements });
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
