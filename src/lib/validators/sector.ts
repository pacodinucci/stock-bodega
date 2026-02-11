import { z } from "zod";

const SectorCodeSchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[a-z0-9_-]+$/i, "Use letters, numbers, _ or -");

export const SectorCreateSchema = z.object({
  name: z.string().min(1).max(120),
  code: SectorCodeSchema, // ✅ REQUIRED
  description: z.string().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
});

export const SectorUpdateSchema = z
  .object({
    name: z.string().min(1).max(120),
    code: SectorCodeSchema,
    description: z.string().max(500).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .partial();

export const SectorListQuerySchema = z.object({
  q: z.string().optional(),
  isActive: z.union([z.literal("true"), z.literal("false")]).optional(),
  take: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});
