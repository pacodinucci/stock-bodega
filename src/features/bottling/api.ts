// src/features/bottling/api.ts
import type {
  ApiResult,
  BottlingListResponseDTO,
  FinishedGoodBatchDTO,
  ListBottlingArgs,
  CreateBottlingArgs,
} from "./types";

function qs(params: Record<string, string | number | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export async function listBottling(
  args: ListBottlingArgs,
): Promise<ApiResult<BottlingListResponseDTO>> {
  try {
    const res = await fetch(
      `/api/bottling${qs({
        finishedGoodId: args.finishedGoodId,
        from: args.from,
        to: args.to,
        take: args.take ?? 50,
        skip: args.skip ?? 0,
      })}`,
      { cache: "no-store", credentials: "include" },
    );

    const payload = await res.json().catch(() => null);

    if (!res.ok) {
      return {
        ok: false,
        message: payload?.message ?? "Error listando embotellados",
        data: payload,
      };
    }

    const data = payload?.data ?? payload;
    return { ok: true, data };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? "Error de red" };
  }
}

export async function getBottlingBatch(
  id: string,
): Promise<ApiResult<FinishedGoodBatchDTO>> {
  try {
    const res = await fetch(`/api/bottling/${id}`, {
      cache: "no-store",
      credentials: "include",
    });

    const payload = await res.json().catch(() => null);

    if (!res.ok) {
      return {
        ok: false,
        message: payload?.message ?? "Error cargando batch",
        data: payload,
      };
    }

    const data = payload?.data ?? payload;
    return { ok: true, data };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? "Error de red" };
  }
}

export async function createBottling(
  args: CreateBottlingArgs,
): Promise<ApiResult<any>> {
  try {
    const res = await fetch("/api/bottling", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(args),
    });

    const payload = await res.json().catch(() => null);

    if (!res.ok) {
      return {
        ok: false,
        message: payload?.message ?? "Error creando embotellado",
        data: payload,
      };
    }

    const data = payload?.data ?? payload;
    return { ok: true, data };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? "Error de red" };
  }
}
