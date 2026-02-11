import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { NextRequest } from "next/server";
import { auth } from "./auth";
import type { UserRole } from "@/generated/prisma/enums";
import { HttpError } from "@/lib/http";
import prisma from "@/lib/db";

// =========================
// Server Components / Pages
// =========================
export const requireAuth = async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) redirect("/login");
  return session;
};

export const requireUnauth = async () => {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (session) redirect("/");
  return session;
};

// =========================
// API Routes (NextRequest)
// =========================

export async function getApiSession(req: NextRequest) {
  const session = await auth.api.getSession({
    headers: req.headers,
  });

  return session ?? null;
}

export async function requireApiAuth(req: NextRequest) {
  const session = await getApiSession(req);
  if (!session) throw new HttpError(401, "Unauthorized");
  return session;
}

/**
 * ✅ IMPORTANT:
 * better-auth session.user NO trae role -> lo resolvemos desde DB.
 */
async function resolveUserRole(session: any): Promise<UserRole> {
  // 1) si ya viene, listo
  const raw = (session?.user as any)?.role as UserRole | undefined;
  if (raw) return raw;

  // 2) fallback: buscar en DB por id
  const userId = (session?.user as any)?.id as string | undefined;
  if (userId) {
    const dbUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });

    if (dbUser?.role) return dbUser.role as UserRole;
  }

  // 3) fallback: buscar por email (por si id no matchea)
  const email = (session?.user as any)?.email as string | undefined;
  if (email) {
    const dbUser = await prisma.user.findUnique({
      where: { email },
      select: { role: true },
    });

    if (dbUser?.role) return dbUser.role as UserRole;
  }

  // default seguro
  return "READONLY";
}

export async function requireApiRole(req: NextRequest, allowed: UserRole[]) {
  const session = await getApiSession(req);
  if (!session) return { ok: false as const, status: 401 as const };

  const role = await resolveUserRole(session);

  if (!allowed.includes(role)) {
    return { ok: false as const, status: 403 as const };
  }

  return { ok: true as const, session, role };
}
