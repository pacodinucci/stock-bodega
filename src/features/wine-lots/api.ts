// src/features/wine-lots/api.ts
import type { WineLotDTO } from "./types";

type ResultOk<T> = { ok: true; data: T };
type ResultErr = { ok: false; message: string; status?: number; details?: any };
export type Result<T> = ResultOk<T> | ResultErr;

// (Opcional) si después querés paginar:
export type WineLotListResponse = {
  items: WineLotDTO[];
  total?: number;
  take?: number;
  skip?: number;
};

function pickItemsArray(payload: any): WineLotDTO[] {
  const root = payload?.data ?? payload;
  const maybeItems = root?.items ?? root;
  return Array.isArray(maybeItems) ? (maybeItems as WineLotDTO[]) : [];
}

export function isWineLotActive(lot: WineLotDTO): boolean {
  if ((lot as any).status) return (lot as any).status === "ACTIVE";
  if (typeof (lot as any).isVigente === "boolean")
    return (lot as any).isVigente;
  if (typeof (lot as any).isActive === "boolean") return (lot as any).isActive;
  if ((lot as any).endedAt || (lot as any).closedAt) return false;
  return true;
}

export async function listWineLots(): Promise<Result<WineLotDTO[]>> {
  try {
    const res = await fetch("/api/wine-lots", {
      method: "GET",
      cache: "no-store",
      credentials: "include",
    });

    const json = await res.json().catch(() => null);

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        message: json?.message ?? "No se pudieron cargar los lotes",
        details: json?.details,
      };
    }

    const items = pickItemsArray(json);
    return { ok: true, data: items };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? "Error de red" };
  }
}
