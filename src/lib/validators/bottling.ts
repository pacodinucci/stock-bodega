// src/lib/validators/bottling.ts
import { z } from "zod";

export const BottlingCreateSchema = z.object({
  fromVesselId: z.string().min(1),

  // UI manda 750 por ahora
  mlPerBottle: z.coerce.number().int().positive(),

  bottles: z.coerce.number().int().positive(),

  // ✅ opcional: si viene lo usamos, si no lo resolvemos por mlPerBottle
  finishedGoodId: z.string().min(1).optional().nullable(),

  extraLossLiters: z.coerce.number().min(0).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

export type BottlingCreateInput = z.infer<typeof BottlingCreateSchema>;
