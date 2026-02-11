import prisma from "@/lib/db";
import { normalizePhone } from "@/lib/phone";

export async function requireBotPhoneAllowlist(fromPhoneRaw: string) {
  const phone = normalizePhone(fromPhoneRaw);

  if (!phone) {
    return {
      ok: false as const,
      status: 400 as const,
      reason: "invalid_phone",
    };
  }

  const user = await prisma.user.findFirst({
    where: { phone },
    select: { id: true, name: true, email: true, phone: true, role: true },
  });

  if (!user) {
    return {
      ok: false as const,
      status: 403 as const,
      reason: "not_allowed",
      phone,
    };
  }

  return { ok: true as const, user, phone };
}
