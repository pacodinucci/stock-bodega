import { z } from "zod";

export const StockAdjustmentCreateSchema = z.object({
  mode: z.enum(["SET_ABSOLUTE", "DELTA"]).default("SET_ABSOLUTE"),

  // SET_ABSOLUTE: newBottles/newBoxes
  newBottles: z.coerce.number().int().min(0).optional(),
  newBoxes: z.coerce.number().int().min(0).nullable().optional(),

  // DELTA: deltaBottles/deltaBoxes
  deltaBottles: z.coerce.number().int().optional(),
  deltaBoxes: z.coerce.number().int().nullable().optional(),

  reason: z.string().max(300).optional().nullable(),
});

export const StockAdjustmentListQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  take: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});
