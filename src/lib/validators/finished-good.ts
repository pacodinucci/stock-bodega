import { z } from "zod";

export const FinishedGoodCreateSchema = z.object({
  sku: z.string().min(1).max(60),
  name: z.string().min(1).max(160),
  mlPerBottle: z.coerce.number().int().min(50).max(5000), // ej 750
});

export const FinishedGoodUpdateSchema = FinishedGoodCreateSchema.partial();

export const FinishedGoodListQuerySchema = z.object({
  q: z.string().optional(),
  take: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});
