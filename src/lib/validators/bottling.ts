import { z } from "zod";

export const BottlingCreateSchema = z.object({
  occurredAt: z.string().datetime().optional(),
  reference: z.string().max(120).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),

  fromVesselId: z.string().min(1),

  finishedGoodId: z.string().min(1),

  bottles: z.coerce.number().int().positive(),
  boxes: z.coerce.number().int().nonnegative().optional().nullable(),

  // opcional si querés registrar “merma” adicional manual
  extraLossLiters: z.coerce.number().min(0).optional().nullable(),
});
