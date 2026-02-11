// ✅ src/features/sectors/components/sectors-form.tsx
"use client";

import * as React from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from "@/components/ui/form";

export type SectorFormValues = {
  name: string;
  description?: string;
  code?: string;
};

export type CreateSectorPayload = {
  name: string;
  code: string;
  description?: string;
};

export type SectorFormSubmitResult =
  | { ok: true }
  | { ok: false; field?: "name" | "description" | "code"; message: string };

type Props = {
  submitLabel?: string;
  defaultValues?: Partial<SectorFormValues>;
  onSubmit: (payload: CreateSectorPayload) => Promise<SectorFormSubmitResult>;
  onCancel?: () => void;
  autoFocus?: boolean;
};

function slugCodeFromName(name: string) {
  const raw = name.trim();
  if (!raw) return "";

  const noAccents = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  const cleaned = noAccents
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, "-");

  return cleaned.toUpperCase().replace(/-+/g, "-").slice(0, 40);
}

const SectorSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(60, "Máx 60"),
  description: z
    .string()
    .trim()
    .max(200, "Máx 200")
    .optional()
    .or(z.literal("")),
  code: z.string().trim().max(40, "Máx 40").optional().or(z.literal("")),
});

type SchemaValues = z.infer<typeof SectorSchema>;

export function SectorsForm({
  submitLabel = "Crear sector",
  defaultValues,
  onSubmit,
  onCancel,
  autoFocus = true,
}: Props) {
  const form = useForm<SchemaValues>({
    resolver: zodResolver(SectorSchema),
    defaultValues: {
      name: defaultValues?.name ?? "",
      description: defaultValues?.description ?? "",
      code: defaultValues?.code ?? "",
    },
    mode: "onSubmit",
  });

  const watchedName = form.watch("name");
  const watchedCode = form.watch("code");

  const effectiveCode =
    (watchedCode?.trim()
      ? watchedCode.trim()
      : slugCodeFromName(watchedName)) || "";

  const saving = form.formState.isSubmitting;

  async function handleSubmit(values: SchemaValues) {
    const name = values.name.trim();

    // code opcional: si no viene, lo generamos
    const codeRaw = (values.code ?? "").trim();
    const code = codeRaw ? codeRaw : slugCodeFromName(name);

    if (!code) {
      form.setError("code", {
        type: "manual",
        message: "No se pudo generar el código",
      });
      return;
    }

    const descriptionRaw = (values.description ?? "").trim();
    const description = descriptionRaw ? descriptionRaw : undefined;

    try {
      const result = await onSubmit({ name, code, description });

      if (!result.ok) {
        if (result.field) {
          form.setError(result.field, {
            type: "manual",
            message: result.message,
          });
        } else {
          form.setError("name", { type: "manual", message: result.message });
        }
        return;
      }

      form.reset({ name: "", description: "", code: "" });
    } catch (err: any) {
      form.setError("name", {
        type: "manual",
        message: err?.message ?? "No se pudo guardar",
      });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        {/* Nombre */}
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Nombre</FormLabel>
              <FormControl>
                <Input
                  placeholder="Ej: Barricas"
                  {...field}
                  autoFocus={autoFocus}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Descripción */}
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Descripción</FormLabel>
              <FormControl>
                <Input
                  placeholder="Opcional (ej: zona de crianza)"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        {/* Código */}
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Código</FormLabel>
              <FormControl>
                <Input placeholder="Opcional (ej: BARRICAS)" {...field} />
              </FormControl>
              <FormDescription>
                Si lo dejás vacío, se genera automáticamente:{" "}
                <span className="font-mono">{effectiveCode || "—"}</span>
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              disabled={saving}
            >
              Cancelar
            </Button>
          )}
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando..." : submitLabel}
          </Button>
        </div>
      </form>
    </Form>
  );
}
