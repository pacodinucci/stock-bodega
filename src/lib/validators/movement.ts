import { z } from "zod";

export const MovementTypeSchema = z.enum([
  "FILL_INITIAL",
  "TRANSFER",
  "BLEND",
  "BOTTLING",
  "ADJUSTMENT",
]);

export const MovementLineInputSchema = z
  .object({
    liters: z.coerce.number().positive(),

    fromVesselId: z.string().min(1).optional().nullable(),
    toVesselId: z.string().min(1).optional().nullable(),

    // Option 2: el server puede inferir lotId desde fromVessel.currentLotId
    lotId: z.string().min(1).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    const from = val.fromVesselId ?? null;
    const to = val.toVesselId ?? null;

    if (!from && !to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Cada línea debe tener fromVesselId o toVesselId.",
        path: ["fromVesselId"],
      });
      return;
    }

    if (from && to && from === to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "fromVesselId y toVesselId no pueden ser iguales.",
        path: ["toVesselId"],
      });
    }
  });

export const MovementCreateSchema = z.object({
  type: MovementTypeSchema,

  // ISO string opcional (si no viene, el server usa now())
  occurredAt: z.string().datetime().optional(),

  reference: z.string().max(120).optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),

  lines: z
    .array(MovementLineInputSchema)
    .min(1, "Debe haber al menos una línea."),
});
