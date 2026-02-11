import { z } from "zod";

export const MovementListQuerySchema = z.object({
  type: z
    .enum(["FILL_INITIAL", "TRANSFER", "BLEND", "BOTTLING", "ADJUSTMENT"])
    .optional(),
  from: z.string().datetime().optional(), // ISO
  to: z.string().datetime().optional(),
  vesselId: z.string().optional(), // filtra por from o to
  take: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});
