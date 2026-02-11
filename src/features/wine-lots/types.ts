// src/features/wine-lots/types.ts

export type ID = string;

export type WineLotStatus = "ACTIVE" | "INACTIVE" | "CLOSED" | "CONSUMED";

// espejo del enum Prisma (para UI)
export type WineLotSourceType = "HARVEST" | "PURCHASE" | "BLEND";

export type SectorMiniDTO = {
  id: ID;
  code: string;
  name: string;
};

export type VesselMiniDTO = {
  id: ID;
  code: string;
  name: string;
  type?: "TANK" | "BARREL" | "BIN" | "ROOM" | "OTHER";
  isActive?: boolean | null;
  sector?: SectorMiniDTO | null;

  // ojo: en /api/wine-lots vos estás trayendo currentLiters dentro de vesselsCurrent,
  // pero luego lo “subís” a currentLiters del lot. Igual lo dejamos por si lo querés usar.
  currentLiters?: number | null;
};

export type WineLotDTO = {
  id: ID;

  name: string | null;
  code: string | null;

  varietal?: string | null;
  vintage?: number | null;

  notes?: string | null;

  isComposite?: boolean | null;
  isActive?: boolean | null;

  sourceType?: WineLotSourceType | null;

  // meses (en DB es Decimal, en API suele venir number)
  oakAgingMonths?: number | null;

  endedAt?: string | null;

  createdAt?: string;
  updatedAt?: string;

  // compat legacy (por si tenías UI vieja)
  origin?: string | null;
  harvestYear?: number | null;
  status?: WineLotStatus | null;
  isVigente?: boolean | null;
  closedAt?: string | null;

  // ✅ ubicación actual (según tu mapping del endpoint)
  currentVesselId?: ID | null;
  currentVessel?: VesselMiniDTO | null;

  // ✅ litros actuales (viene del vessel actual)
  currentLiters?: number | null;

  // legacy (no lo usás si dependés de vessel)
  liters?: number | null;
};

// en tu view actual solo usás "active" o "all"
export type WineLotsPreference = "active" | "all";
