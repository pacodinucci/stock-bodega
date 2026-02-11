import { z } from "zod";

export const VesselAdjustmentSchema = z.object({
  occurredAt: z.string().datetime().optional(),
  reference: z.string().max(120).optional().nullable(),
  reason: z.string().max(300).optional().nullable(),

  // delta en litros: negativo = merma/derrame, positivo = corrección/carga manual
  deltaLiters: z.coerce.number().refine((n) => Number.isFinite(n) && n !== 0, {
    message: "deltaLiters must be a non-zero number",
  }),

  // opcional: solo se usa si el vessel está vacío y delta > 0
  lotId: z.string().min(1).optional().nullable(),
});
