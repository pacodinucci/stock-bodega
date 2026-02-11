import { z } from "zod";

/**
 * ---------------------------------------------
 * Create wine-lot (UI)
 * Entrada base: cosecha / compra
 * (BLEND se crea por movimientos, no por CRUD)
 * ---------------------------------------------
 */
export const WineLotCreateSchema = z
  .object({
    // identificadores (UI los genera, pero se validan igual)
    code: z.string().min(1).max(60),
    name: z.string().max(120),

    // atributos enológicos
    vintage: z.coerce.number().int().min(1900).max(2100),
    varietal: z.string().max(120),

    notes: z.string().max(2000).optional().nullable(),

    // estado
    isActive: z.boolean().optional().default(true),

    // origen del vino (solo para alta manual)
    sourceType: z.enum(["HARVEST", "PURCHASE"]),

    // ✅ litros del lote (propiedad del WineLot)
    liters: z.coerce.number().positive("Los litros del lote deben ser > 0"),

    // ✅ crianza inicial (meses)
    // - normalmente 0
    // - puede venir >0 si es vino comprado
    oakAgingMonths: z.coerce
      .number()
      .int()
      .min(0, "La crianza no puede ser negativa")
      .optional()
      .default(0),

    /**
     * ✅ Movimiento inicial opcional: entrada a bodega + ubicación en vessel
     * - Si viene, el backend debe crear un Movement FILL_INITIAL (tx) y actualizar el vessel.
     *
     * Nota: Permitimos null para tolerar UIs que mandan initialFill: null.
     * En el handler: `if (!data.initialFill) { ... }` lo cubre.
     */
    initialFill: z
      .object({
        toVesselId: z.string().min(1, "Seleccioná un vessel"),
        liters: z.coerce.number().positive("Los litros deben ser mayores a 0"),

        // opcionales (si no vienen, el backend usa defaults)
        occurredAt: z.string().datetime().optional(),
        reference: z.string().max(120).optional().nullable(),
        notes: z.string().max(2000).optional().nullable(),
      })
      .optional()
      .nullable(),
  })
  .superRefine((val, ctx) => {
    // regla de negocio: cosecha arranca sin crianza (0)
    if (val.sourceType === "HARVEST" && (val.oakAgingMonths ?? 0) !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["oakAgingMonths"],
        message: "Un lote de cosecha debe iniciar con crianza 0.",
      });
    }

    // liters del lote siempre > 0 (zod ya lo valida, pero por si llega NaN)
    if (!(val.liters > 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["liters"],
        message: "Los litros del lote deben ser > 0",
      });
    }

    // validación extra coherente
    if (val.initialFill) {
      if (!val.initialFill.toVesselId?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["initialFill", "toVesselId"],
          message: "Seleccioná un vessel",
        });
      }

      if (!(val.initialFill.liters > 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["initialFill", "liters"],
          message: "Los litros deben ser mayores a 0",
        });
      }

      // ✅ coherencia: si hay initialFill, sus litros deben igualar los del lote
      if (val.initialFill.liters !== val.liters) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["initialFill", "liters"],
          message:
            "Los litros del movimiento inicial deben coincidir con los litros del lote.",
        });
      }
    }
  });

/**
 * ---------------------------------------------
 * Update wine-lot
 * ---------------------------------------------
 * Permitimos:
 * - name, notes, isActive
 *
 * NO permitimos:
 * - code (evita romper referencias humanas)
 * - vintage/varietal/sourceType (identidad/enología base)
 * - oakAgingMonths (se gestiona por movimientos)
 * - endedAt (server-only / cierre automático)
 * - isComposite (server-only)
 * - liters (si los litros cambian, tiene que ser por ADJUSTMENT / movimientos)
 */
export const WineLotUpdateSchema = z.object({
  name: z.string().max(120).optional(),
  notes: z.string().max(2000).optional().nullable(),
  isActive: z.boolean().optional(),
});

/**
 * ---------------------------------------------
 * List / search wine-lots
 * ---------------------------------------------
 */
export const WineLotListQuerySchema = z.object({
  q: z.string().optional(),

  vintage: z.coerce.number().int().optional(),

  isComposite: z.union([z.literal("true"), z.literal("false")]).optional(),
  isActive: z.union([z.literal("true"), z.literal("false")]).optional(),

  // para filtrar en listados (incluye BLEND porque existe en DB)
  sourceType: z.enum(["HARVEST", "PURCHASE", "BLEND"]).optional(),

  take: z.coerce.number().int().min(1).max(100).optional(),
  skip: z.coerce.number().int().min(0).optional(),
});
