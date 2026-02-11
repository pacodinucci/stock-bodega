// src/features/wine-lots/components/create-wine-lot-form.tsx
"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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

/* ============================
 * Types (local)
 * ============================ */
type VesselListItem = {
  id: string;
  name: string;
  code: string;
  type: "TANK" | "BARREL" | "BIN" | "ROOM" | "OTHER";
  isActive?: boolean;
};

/* ============================
 * Schema (inputs reales)
 * - lotLiters: propiedad del WineLot
 * - Ubicación inicial: opcional (solo vesselId)
 * - ✅ oakAgingMonths: siempre editable (según lo que pedís)
 * ============================ */
const CreateWineLotSchema = z
  .object({
    varietal: z.string().trim().min(1, "El varietal es obligatorio"),
    vintage: z.coerce
      .number()
      .int()
      .min(1900, "Año inválido")
      .max(2100, "Año inválido"),

    sourceType: z.enum(["HARVEST", "PURCHASE"]),

    // ✅ siempre permitido (>=0)
    oakAgingMonths: z.coerce
      .number()
      .int()
      .min(0, "La crianza no puede ser negativa")
      .optional()
      .default(0),

    // ✅ litros del lote (obligatorio)
    lotLiters: z.coerce.number().positive("Los litros del lote deben ser > 0"),

    // ✅ Ubicación inicial (opcional)
    vesselId: z.string().optional(),
  })
  .superRefine((val, ctx) => {
    // vesselId opcional, pero si viene, que no sea string vacío
    if (val.vesselId !== undefined && val.vesselId.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vesselId"],
        message: "Seleccioná una vasija válida.",
      });
    }
  });

type CreateWineLotValues = z.infer<typeof CreateWineLotSchema>;

type Props = {
  onCreated?: () => void;
  onCancel?: () => void;
};

/* ============================
 * Helpers derivados
 * ============================ */
function buildName(varietal: string, vintage: number) {
  return `${varietal.trim()} ${vintage}`;
}

function buildCode(varietal: string, vintage: number) {
  const abbr = varietal.trim().toUpperCase().replace(/\s+/g, "").slice(0, 3);
  return `${abbr}-${vintage}`;
}

function fmtVesselLabel(v: VesselListItem) {
  return `${v.code} · ${v.name} (${v.type})`;
}

function isFiniteNumber(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

export function CreateWineLotForm({ onCreated, onCancel }: Props) {
  const [submitting, setSubmitting] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const [vesselsLoading, setVesselsLoading] = React.useState(false);
  const [vesselsError, setVesselsError] = React.useState<string | null>(null);
  const [vessels, setVessels] = React.useState<VesselListItem[]>([]);

  const form = useForm<CreateWineLotValues>({
    resolver: zodResolver(
      CreateWineLotSchema,
    ) as unknown as Resolver<CreateWineLotValues>,
    defaultValues: {
      varietal: "",
      vintage: new Date().getFullYear(),
      sourceType: "HARVEST",
      oakAgingMonths: 0,
      lotLiters: 0,
      vesselId: undefined,
    },
    mode: "onChange",
  });

  const varietal = form.watch("varietal");
  const vintage = form.watch("vintage");

  const name = varietal && vintage ? buildName(varietal, vintage) : "";
  const code = varietal && vintage ? buildCode(varietal, vintage) : "";

  const loadVessels = React.useCallback(async () => {
    setVesselsLoading(true);
    setVesselsError(null);

    const res = await fetch("/api/vessels", {
      method: "GET",
      credentials: "include",
    });

    const json = await res.json().catch(() => null);

    if (!res.ok) {
      setVessels([]);
      setVesselsError(json?.message ?? "No se pudieron cargar las vasijas");
      setVesselsLoading(false);
      return;
    }

    // soportar formatos:
    // - { data: { items: [...] } }
    // - { items: [...] }
    // - [...]
    const items: any[] = Array.isArray(json?.data?.items)
      ? json.data.items
      : Array.isArray(json?.items)
        ? json.items
        : Array.isArray(json)
          ? json
          : [];

    const parsed: VesselListItem[] = items
      .map((v) => ({
        id: String(v.id),
        name: String(v.name ?? ""),
        code: String(v.code ?? ""),
        type: v.type as VesselListItem["type"],
        isActive: v.isActive ?? true,
      }))
      .filter((v) => !!v.id && !!v.code)
      .filter((v) => v.isActive !== false);

    setVessels(parsed);
    setVesselsLoading(false);
  }, []);

  React.useEffect(() => {
    loadVessels();
  }, [loadVessels]);

  async function onSubmit(values: CreateWineLotValues) {
    console.log(values);
    setSubmitting(true);
    setServerError(null);

    const derivedName = buildName(values.varietal, values.vintage);
    const derivedCode = buildCode(values.varietal, values.vintage);

    const vesselId = values.vesselId?.trim();
    const hasVessel = !!vesselId;

    // ✅ liters del movimiento inicial = litros del lote
    const litersForFill = values.lotLiters;

    const payload: any = {
      varietal: values.varietal.trim(),
      vintage: values.vintage,
      sourceType: values.sourceType,

      // ✅ siempre editable
      oakAgingMonths: values.oakAgingMonths ?? 0,

      // ✅ litros del lote (WineLot.liters)
      liters: litersForFill,

      // ✅ derivados
      name: derivedName,
      code: derivedCode,

      // ✅ backend espera initialFill
      initialFill: hasVessel
        ? {
            toVesselId: vesselId,
            liters: litersForFill,
          }
        : null,
    };

    const res = await fetch("/api/wine-lots", {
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

      setServerError(json?.message ?? "No se pudo crear el wine-lot");
      setSubmitting(false);
      return;
    }

    setSubmitting(false);

    form.reset({
      varietal: "",
      vintage: new Date().getFullYear(),
      sourceType: "HARVEST",
      oakAgingMonths: 0,
      lotLiters: 0,
      vesselId: undefined,
    });

    onCreated?.();
  }

  return (
    <div className="space-y-4">
      {serverError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {serverError}
        </div>
      ) : null}

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {/* Datos del lote */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="varietal"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Varietal</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Malbec"
                      {...field}
                      disabled={submitting}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="vintage"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Año</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={1900}
                      max={2100}
                      step={1}
                      {...field}
                      disabled={submitting}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="sourceType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Origen</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={submitting}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Seleccionar origen" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="z-[9999]" position="popper">
                      <SelectItem value="HARVEST">Cosecha</SelectItem>
                      <SelectItem value="PURCHASE">Compra</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="oakAgingMonths"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Crianza en roble (meses)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={0}
                      step={1}
                      value={isFiniteNumber(field.value) ? field.value : 0}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const n = raw === "" ? 0 : Number(raw);
                        field.onChange(Number.isFinite(n) ? n : 0);
                      }}
                      // ✅ ahora SIEMPRE editable (salvo submitting)
                      disabled={submitting}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {/* ✅ Litros del lote */}
          <FormField
            control={form.control}
            name="lotLiters"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Litros del lote</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    value={field.value ?? 0}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const n = raw === "" ? 0 : Number(raw);
                      field.onChange(Number.isFinite(n) ? n : 0);
                    }}
                    disabled={submitting}
                    placeholder="Ej: 1200"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Preview derivado */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FormLabel>Nombre</FormLabel>
              <Input value={name} readOnly />
            </div>
            <div>
              <FormLabel>Código</FormLabel>
              <Input value={code} readOnly />
            </div>
          </div>

          {/* Ubicación inicial (opcional) */}
          <div className="rounded-md border p-3 space-y-3">
            <div className="space-y-0.5">
              <div className="text-sm font-medium">Ubicación inicial</div>
              <div className="text-xs text-muted-foreground">
                Si seleccionás una vasija, el sistema genera un movimiento
                inicial (FILL_INITIAL) con los <b>litros del lote</b> y asigna
                el lote a esa vasija.
              </div>
            </div>

            <FormField
              control={form.control}
              name="vesselId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Vasija</FormLabel>

                  <Select
                    value={field.value ?? ""}
                    onValueChange={(v) => field.onChange(v || undefined)}
                    disabled={submitting || vesselsLoading}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue
                          placeholder={
                            vesselsLoading
                              ? "Cargando..."
                              : "Seleccionar vasija"
                          }
                        />
                      </SelectTrigger>
                    </FormControl>

                    <SelectContent className="z-[9999]" position="popper">
                      {vessels.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {fmtVesselLabel(v)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {vesselsError ? (
                    <div className="text-xs text-destructive mt-1">
                      {vesselsError}{" "}
                      <button
                        type="button"
                        className="underline"
                        onClick={loadVessels}
                        disabled={submitting}
                      >
                        Reintentar
                      </button>
                    </div>
                  ) : null}

                  <FormMessage />

                  {field.value ? (
                    <div className="pt-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          form.setValue("vesselId", undefined, {
                            shouldValidate: true,
                          });
                        }}
                        disabled={submitting}
                      >
                        Limpiar ubicación
                      </Button>
                    </div>
                  ) : null}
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
              disabled={submitting || !form.formState.isValid || !name || !code}
            >
              {submitting ? "Creando..." : "Crear"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
