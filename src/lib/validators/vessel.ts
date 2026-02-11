import { z } from "zod";

export const VesselTypeSchema = z.enum([
  "TANK",
  "BARREL",
  "BIN",
  "ROOM",
  "OTHER",
]);

export const VesselCreateSchema = z.object({
  name: z.string().min(1).max(120),

  // ✅ Vessel.code es NOT NULL en Prisma => requerido
  code: z
    .string()
    .min(1)
    .max(40)
    .regex(/^[a-z0-9_-]+$/i, "Use letters, numbers, _ or -"),

  type: VesselTypeSchema,

  // ✅ Decimal? => number ok, pero permitimos 0
  capacityLiters: z.coerce.number().min(0).optional().nullable(),

  // ✅ nullable para permitir "sin sector"
  sectorId: z.string().min(1).optional().nullable(),

  isActive: z.boolean().optional(),
});

export const VesselUpdateSchema = VesselCreateSchema.partial();

export const VesselListQuerySchema = z.object({
  q: z.string().optional(),
  type: VesselTypeSchema.optional(),
  sectorId: z.string().optional(),
  isActive: z.union([z.literal("true"), z.literal("false")]).optional(),
  take: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});
