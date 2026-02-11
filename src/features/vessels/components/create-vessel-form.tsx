"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";

import { VesselCreateSchema } from "@/lib/validators/vessel";
import type { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type VesselFormValues = z.infer<typeof VesselCreateSchema>;

type Props = {
  sectorId: string;
  onSuccess?: () => void; // cerrar modal + refetch afuera
  onCancel?: () => void; // cerrar modal afuera
};

const CreateVesselForm = ({ sectorId, onSuccess, onCancel }: Props) => {
  const form = useForm<VesselFormValues>({
    resolver: zodResolver(
      VesselCreateSchema,
    ) as unknown as Resolver<VesselFormValues>,
    defaultValues: {
      name: "",
      code: "",
      type: "TANK",
      capacityLiters: null,
      sectorId,
      isActive: true,
    },
    mode: "onChange",
  });

  const [submitting, setSubmitting] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  // ✅ resetea cuando cambia sectorId (o cuando el padre remonta el componente)
  React.useEffect(() => {
    form.reset({
      name: "",
      code: "",
      type: "TANK",
      capacityLiters: null,
      sectorId,
      isActive: true,
    });
    setServerError(null);
    setSubmitting(false);
  }, [sectorId, form]);

  async function onSubmit(values: VesselFormValues) {
    setSubmitting(true);
    setServerError(null);

    const payload: VesselFormValues = {
      ...values,
      name: values.name.trim(),
      code: values.code.trim().toUpperCase(),
      sectorId, // ✅ forzado al sector actual
      capacityLiters: values.capacityLiters ?? null,
      isActive: values.isActive ?? true,
    };

    const res = await fetch("/api/vessels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(payload),
    });

    const json = await res.json().catch(() => null);

    if (!res.ok) {
      const details = json?.details;
      const fieldErrors = details?.fieldErrors as
        | Record<string, string[]>
        | undefined;

      if (fieldErrors) {
        for (const [field, msgs] of Object.entries(fieldErrors)) {
          const msg = msgs?.[0];
          if (msg)
            form.setError(field as any, { type: "server", message: msg });
        }
      }

      setServerError(json?.message ?? "No se pudo crear el espacio");
      setSubmitting(false);
      return;
    }

    onSuccess?.();
    setSubmitting(false);
  }

  return (
    <Form {...form}>
      <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
        {serverError ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
            {serverError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="sm:col-span-2">
                <FormLabel>Nombre</FormLabel>
                <FormControl>
                  <Input placeholder="Tanque 01" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="code"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Código</FormLabel>
                <FormControl>
                  <Input placeholder="T01" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Seleccionar..." />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="TANK">Tanque</SelectItem>
                    <SelectItem value="BARREL">Barrica</SelectItem>
                    <SelectItem value="BIN">Bin</SelectItem>
                    <SelectItem value="ROOM">Sala</SelectItem>
                    <SelectItem value="OTHER">Otro</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="capacityLiters"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Capacidad (L)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    value={field.value ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      field.onChange(v === "" ? null : Number(v));
                    }}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="isActive"
            render={({ field }) => (
              <FormItem className="flex items-center justify-between rounded-md border p-3 sm:col-span-2">
                <div className="space-y-0.5">
                  <FormLabel>Activa</FormLabel>
                  <div className="text-xs text-muted-foreground">
                    Si está desactivada, no se podrá usar en movimientos.
                  </div>
                </div>
                <FormControl>
                  <Switch
                    checked={!!field.value}
                    onCheckedChange={field.onChange}
                  />
                </FormControl>
              </FormItem>
            )}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={submitting || !form.formState.isValid}
          >
            {submitting ? "Creando..." : "Crear"}
          </Button>
        </div>
      </form>
    </Form>
  );
};

export default CreateVesselForm;
