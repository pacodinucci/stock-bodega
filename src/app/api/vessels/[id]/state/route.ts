import { NextRequest } from "next/server";
import { requireApiRole } from "@/lib/auth-utils";
import { ok, prismaErrorToResponse, unauthorized, forbidden } from "@/lib/http";
import { getVesselState } from "@/lib/services/vessel-state";

type Params = { params: { id: string } };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const authz = await requireApiRole(req, ["ADMIN", "OPERATOR", "READONLY"]);
    if (!authz.ok) return authz.status === 401 ? unauthorized() : forbidden();

    const state = await getVesselState(params.id);
    return ok(state);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
