// src/features/movements/api.ts
import type { ApiResult, MovementListResponse } from "./types";

export type ListMovementsParams = {
  type?: string;
  from?: string; // ISO
  to?: string; // ISO
  vesselId?: string;
  take?: number;
  skip?: number;
};

export async function listMovements(
  params: ListMovementsParams,
): Promise<ApiResult<MovementListResponse>> {
  try {
    const sp = new URLSearchParams();

    if (params.type) sp.set("type", params.type);
    if (params.from) sp.set("from", params.from);
    if (params.to) sp.set("to", params.to);
    if (params.vesselId) sp.set("vesselId", params.vesselId);
    if (params.take != null) sp.set("take", String(params.take));
    if (params.skip != null) sp.set("skip", String(params.skip));

    const res = await fetch(`/api/movements?${sp.toString()}`, {
      cache: "no-store",
      credentials: "include",
    });

    const json = await res.json().catch(() => null);

    if (!res.ok) {
      return {
        ok: false,
        message: json?.message ?? "No se pudo cargar movimientos",
      };
    }

    const data = (json?.data ?? json) as MovementListResponse;
    return { ok: true, data };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? "Error de red" };
  }
}

/**
 * Placeholder: lo completamos cuando pegues MovementCreateSchema.
 * Igual te lo dejo con shape genérico para mantener estructura.
 */
export async function createMovement(payload: any): Promise<ApiResult<any>> {
  try {
    const res = await fetch(`/api/movements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => null);

    if (!res.ok) {
      return {
        ok: false,
        message: json?.message ?? "No se pudo crear el movimiento",
        data: json?.details ?? null,
      };
    }

    return { ok: true, data: json?.data ?? json };
  } catch (e: any) {
    return { ok: false, message: e?.message ?? "Error de red" };
  }
}
