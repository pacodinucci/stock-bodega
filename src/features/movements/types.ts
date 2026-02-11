// src/features/movements/types.ts

export type MovementLineDTO = {
  id: string;

  lotId: string | null;
  liters: number | null;
  agingMonths?: number | null;

  fromVesselId: string | null;
  toVesselId: string | null;

  lot?: { id: string; code: string; name: string | null } | null;

  fromVessel?: { id: string; name: string; code: string; type: string } | null;
  toVessel?: { id: string; name: string; code: string; type: string } | null;
};

export type MovementComponentDTO = {
  id: string;

  childLotId: string | null;
  childLot?: { id: string; code: string; name: string | null } | null;

  // otros campos pueden existir (ratio/liters/etc). No los usamos en el listado.
};

export type MovementDTO = {
  id: string;
  type: string;
  occurredAt: string;
  note?: string | null;

  lines: MovementLineDTO[];
  components: MovementComponentDTO[];
};

export type MovementListResponse = {
  items: MovementDTO[];
  total: number;
  take: number;
  skip: number;
};

// patrón que venís usando en el front
export type ApiResult<T> =
  | { ok: true; data: T; message?: string }
  | { ok: false; message: string; data?: null };
