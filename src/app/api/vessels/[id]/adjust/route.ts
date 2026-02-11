import { NextRequest } from "next/server";
import { requireApiRole } from "@/lib/auth-utils";
import {
  created,
  badRequest,
  prismaErrorToResponse,
  unauthorized,
  forbidden,
} from "@/lib/http";
import { VesselAdjustmentSchema } from "@/lib/validators/vessel-adjustment";
import { applyVesselAdjustment } from "@/lib/services/vessel-adjustment";

type Params = { params: { id: string } };

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const body = await req.json().catch(() => null);
    const parsed = VesselAdjustmentSchema.safeParse(body);
    if (!parsed.success)
      return badRequest("Invalid body", parsed.error.flatten());

    const result = await applyVesselAdjustment({
      vesselId: params.id,
      occurredAt: parsed.data.occurredAt,
      reference: parsed.data.reference ?? null,
      reason: parsed.data.reason ?? null,
      deltaLiters: parsed.data.deltaLiters,
      lotId: parsed.data.lotId ?? null,
    });

    return created(result);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
