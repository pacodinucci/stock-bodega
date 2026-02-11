import { z } from "zod";

export const FinishedGoodBatchListQuerySchema = z.object({
  finishedGoodId: z.string().optional(),
  q: z.string().optional(), // busca por code o sku o name
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  take: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});
