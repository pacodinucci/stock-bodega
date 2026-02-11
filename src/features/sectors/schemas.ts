import { z } from "zod";

export const createSectorSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio")
    .max(60, "Máximo 60 caracteres"),
});

export type CreateSectorInput = z.infer<typeof createSectorSchema>;
