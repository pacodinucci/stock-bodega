import { z } from "zod";

export const FinishedGoodStockPatchSchema = z.object({
  // set absoluto (recomendado para conteo físico)
  bottlesAvailable: z.coerce.number().int().min(0).optional(),
  boxesAvailable: z.coerce.number().int().min(0).nullable().optional(),

  // opcional: motivo del ajuste
  reason: z.string().max(300).optional().nullable(),
});
