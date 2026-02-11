import { NextRequest } from "next/server";
import { requireApiAuth } from "@/lib/auth-utils";
import { created, badRequest, prismaErrorToResponse } from "@/lib/http";
import { BottlingCreateSchema } from "@/lib/validators/bottling";
import { applyBottling } from "@/lib/services/bottling";

export async function POST(req: NextRequest) {
  try {
    await requireApiAuth(req);

    const body = await req.json().catch(() => null);
    const parsed = BottlingCreateSchema.safeParse(body);
    if (!parsed.success)
      return badRequest("Invalid body", parsed.error.flatten());

    const result = await applyBottling(parsed.data);
    return created(result);
  } catch (err) {
    return prismaErrorToResponse(err);
  }
}
