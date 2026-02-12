// src/lib/validators/bottling-read.ts
import { z } from "zod";

export const BottlingListQuerySchema = z.object({
  finishedGoodId: z.string().min(1).optional(),
  from: z.string().min(1).optional(),
  to: z.string().min(1).optional(),
  take: z.coerce.number().int().min(1).max(200).optional().default(50),
  skip: z.coerce.number().int().min(0).optional().default(0),
});

export type BottlingListQuery = z.infer<typeof BottlingListQuerySchema>;
