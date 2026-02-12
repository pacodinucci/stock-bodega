// src/features/bottling/types.ts

export type FinishedGoodDTO = {
  id: string;
  sku: string;
  name: string;
  mlPerBottle: number;
};

export type FinishedGoodStockDTO = {
  id: string;
  batchId: string;
  bottlesAvailable: number;
  boxesAvailable: number | null;
  updatedAt: string;
};

export type VesselMiniDTO = {
  id: string;
  name: string;
  code: string;
  type: string;
};

export type LotMiniDTO = {
  id: string;
  code: string;
  name: string | null;
};

export type MovementMiniDTO = {
  id: string;
  type: string;
  occurredAt: string;
  reference: string | null;
};

export type MovementLineDTO = {
  id: string;
  liters: number;
  fromVesselId: string | null;
  toVesselId: string | null;
  lotId: string;
  finishedGoodBatchId: string | null;

  lot?: LotMiniDTO;
  fromVessel?: VesselMiniDTO | null;
  movement?: MovementMiniDTO;
};

export type FinishedGoodBatchDTO = {
  id: string;
  finishedGoodId: string;
  code: string;
  bottledAt: string;
  bottles: number;
  boxes: number | null;
  notes: string | null;

  finishedGood?: FinishedGoodDTO;
  stock?: FinishedGoodStockDTO | null;
  movementLines?: MovementLineDTO[];
};

export type BottlingListResponseDTO = {
  items: FinishedGoodBatchDTO[];
  total: number;
  take: number;
  skip: number;
};

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; message: string; data?: any };

export type ListBottlingArgs = {
  finishedGoodId?: string;
  from?: string;
  to?: string;
  take?: number;
  skip?: number;
};

/**
 * ✅ Nuevo contrato de creación:
 * - sin occurredAt/reference/boxes
 * - mlPerBottle requerido (hoy 750)
 * - finishedGoodId opcional
 */
export type CreateBottlingArgs = {
  fromVesselId: string;

  mlPerBottle: number; // 750

  bottles: number;

  finishedGoodId?: string | null;

  extraLossLiters?: number | null;
  notes?: string | null;
};
