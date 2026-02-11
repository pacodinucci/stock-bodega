// src/features/movements/components/create-movement-dialog.tsx
"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, type Resolver } from "react-hook-form";
import type { z } from "zod";

import { MovementCreateSchema } from "@/lib/validators/movement";

import { ResponsiveDialog } from "@/components/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";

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

import { createMovement } from "../api";

type MovementFormValues = z.infer<typeof MovementCreateSchema>;

type LotMini = { id: string; code?: string | null; name?: string | null };

type VesselOpt = {
  id: string;
  code: string;
  name: string;
  type?: string;
  currentLot?: LotMini | null;
};

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: () => void;
};

function fmtLotMini(lot?: LotMini | null) {
  if (!lot) return "—";
  const code = lot.code?.trim();
  const name = lot.name?.trim();
  if (code && name) return `${code} · ${name}`;
  if (code) return code;
  if (name) return name;
  return lot.id;
}

function fmtVesselLabel(v: VesselOpt) {
  const left = v.code ? v.code : v.id;
  const right = v.name ? v.name : "";
  return right ? `${left} · ${right}` : left;
}

function toIsoDateTimeLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getFullYear()}-` +
    `${pad(d.getMonth() + 1)}-` +
    `${pad(d.getDate())}T` +
    `${pad(d.getHours())}:` +
    `${pad(d.getMinutes())}`
  );
}

function localInputToIso(v: string) {
  if (!v) return v;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toISOString();
}

async function readJsonOrThrow(res: Response, label: string) {
  const ct = res.headers.get("content-type") ?? "";
  const isJson = ct.includes("application/json");

  if (!isJson) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `${label}: respuesta no-JSON (posible redirect/auth). Status ${res.status}. ` +
        (text ? `Primeros chars: ${text.slice(0, 80)}` : ""),
    );
  }

  const json = await res.json().catch(() => null);
  if (!json) {
    throw new Error(`${label}: JSON vacío o inválido. Status ${res.status}`);
  }

  return json;
}

function extractItems(payload: any): any[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;

  const d = payload.data ?? payload;

  if (Array.isArray(d?.items)) return d.items;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.items?.items)) return d.items.items;

  return [];
}

function pickCurrentLot(v: any): LotMini | null {
  const cand =
    v?.currentLot ??
    v?.currentWineLot ??
    v?.wineLot ??
    v?.lot ??
    v?.activeLot ??
    v?.activeWineLot ??
    null;

  if (!cand) return null;

  if (typeof cand === "string") return { id: cand };

  const id = cand?.id;
  if (!id || typeof id !== "string") return null;

  return {
    id,
    code: cand?.code ?? null,
    name: cand?.name ?? null,
  };
}

export function CreateMovementDialog({ open, onOpenChange, onCreated }: Props) {
  const [submitting, setSubmitting] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const [vessels, setVessels] = React.useState<VesselOpt[]>([]);
  const [loadingOptions, setLoadingOptions] = React.useState(false);

  const form = useForm<MovementFormValues>({
    resolver: zodResolver(
      MovementCreateSchema,
    ) as unknown as Resolver<MovementFormValues>,
    defaultValues: {
      type: "TRANSFER" as any,
      occurredAt: new Date().toISOString() as any,
      note: "" as any,
      lines: [
        {
          fromVesselId: null,
          toVesselId: null,
          liters: null,
        },
      ] as any,
      components: [] as any,
    } as any,
    mode: "onChange",
  });

  const type = form.watch("type" as any) as string;

  const linesFA = useFieldArray({
    control: form.control,
    name: "lines" as any,
  });

  const componentsFA = useFieldArray({
    control: form.control,
    name: "components" as any,
  });

  React.useEffect(() => {
    let alive = true;

    if (!open) return;

    (async () => {
      try {
        setLoadingOptions(true);
        setServerError(null);

        const vRes = await fetch("/api/vessels", {
          cache: "no-store",
          credentials: "include",
        });

        const vJson = await readJsonOrThrow(vRes, "Vessels");

        if (!vRes.ok) {
          throw new Error(vJson?.message ?? "No se pudieron cargar vasijas");
        }

        const vItems = extractItems(vJson);

        const vOpts: VesselOpt[] = vItems.map((v: any) => ({
          id: v.id,
          code: v.code ?? "",
          name: v.name ?? "",
          type: v.type ?? undefined,
          currentLot: pickCurrentLot(v),
        }));

        if (!alive) return;
        setVessels(vOpts);
      } catch (e: any) {
        if (!alive) return;
        setVessels([]);
        setServerError(e?.message ?? "Error cargando vasijas");
      } finally {
        if (alive) setLoadingOptions(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [open]);

  function close() {
    onOpenChange(false);
    setServerError(null);
    setSubmitting(false);

    form.reset({
      type: "TRANSFER" as any,
      occurredAt: new Date().toISOString() as any,
      note: "" as any,
      lines: [
        {
          fromVesselId: null,
          toVesselId: null,
          liters: null,
        },
      ] as any,
      components: [] as any,
    } as any);
  }

  const occurredAtLocal = React.useMemo(() => {
    const raw = (form.getValues("occurredAt" as any) ?? "") as any;
    const d = new Date(raw);
    if (!raw || Number.isNaN(d.getTime()))
      return toIsoDateTimeLocalInput(new Date());
    return toIsoDateTimeLocalInput(d);
  }, [open, form]);

  async function onSubmit(values: MovementFormValues) {
    setSubmitting(true);
    setServerError(null);

    try {
      const payload: any = {
        ...values,
        occurredAt:
          typeof (values as any).occurredAt === "string"
            ? (values as any).occurredAt
            : new Date().toISOString(),
        note: (values as any).note ? String((values as any).note).trim() : null,
        lines: Array.isArray((values as any).lines)
          ? (values as any).lines.map((ln: any) => ({
              fromVesselId: ln?.fromVesselId ?? null,
              toVesselId: ln?.toVesselId ?? null,
              liters: ln?.liters ?? null,
            }))
          : [],
      };

      if (
        typeof payload.occurredAt === "string" &&
        payload.occurredAt.includes("T") &&
        payload.occurredAt.length === 16
      ) {
        payload.occurredAt = localInputToIso(payload.occurredAt);
      }

      const res = await createMovement(payload);

      if (!res.ok) {
        const details: any = (res as any).data;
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

        setServerError(res.message);
        setSubmitting(false);
        return;
      }

      setSubmitting(false);
      close();
      onCreated?.();
    } catch (e: any) {
      setSubmitting(false);
      setServerError(e?.message ?? "No se pudo crear el movimiento");
    }
  }

  const showLines = true;
  const showComponents = String(type).toUpperCase().includes("BLEND");

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) close();
        else onOpenChange(true);
      }}
      title="Nuevo movimiento"
      description="Registrá transferencias, ajustes o blends."
    >
      {/* ✅ contenedor que limita el alto total del modal */}
      <div className="max-h-[80vh] overflow-hidden">
        {/* ✅ scroll interno del contenido */}
        <div className="max-h-[calc(80vh-24px)] overflow-y-auto pr-1">
          {serverError ? (
            <div className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
              {serverError}
            </div>
          ) : null}

          {loadingOptions ? (
            <div className="rounded-md border p-4 text-sm text-muted-foreground">
              Cargando vasijas...
            </div>
          ) : (
            <Form {...form}>
              <form
                className="space-y-4"
                onSubmit={form.handleSubmit(onSubmit)}
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <FormField
                    control={form.control}
                    name={"type" as any}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Tipo</FormLabel>
                        <Select
                          value={String(field.value ?? "")}
                          onValueChange={field.onChange}
                          disabled={submitting}
                        >
                          <FormControl>
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Seleccionar..." />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="TRANSFER">TRANSFER</SelectItem>
                            <SelectItem value="IN">IN</SelectItem>
                            <SelectItem value="OUT">OUT</SelectItem>
                            <SelectItem value="ADJUST">ADJUST</SelectItem>
                            <SelectItem value="BLEND">BLEND</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name={"occurredAt" as any}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Fecha y hora</FormLabel>
                        <FormControl>
                          <Input
                            type="datetime-local"
                            defaultValue={occurredAtLocal}
                            disabled={submitting}
                            onChange={(e) =>
                              field.onChange(e.target.value as any)
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name={"note" as any}
                    render={({ field }) => (
                      <FormItem className="sm:col-span-1">
                        <FormLabel>Notas (opcional)</FormLabel>
                        <FormControl>
                          <Textarea
                            rows={2}
                            className="min-h-16 resize-none"
                            placeholder="Ej: Trasiego post-fermentación"
                            value={(field.value ?? "") as any}
                            disabled={submitting}
                            onChange={(e) => field.onChange(e.target.value)}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <Separator />

                {showLines ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="space-y-0.5">
                        <div className="text-sm font-medium">Líneas</div>
                        <div className="text-xs text-muted-foreground">
                          Cada línea representa un traslado/ajuste de litros
                          entre vasijas.
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          linesFA.append({
                            fromVesselId: null,
                            toVesselId: null,
                            liters: null,
                          } as any)
                        }
                        disabled={submitting}
                      >
                        Agregar línea
                      </Button>
                    </div>

                    <div className="space-y-3">
                      {linesFA.fields.map((f, idx) => (
                        <div key={f.id} className="rounded-md border p-3">
                          <div className="mb-3 flex items-center justify-between">
                            <div className="text-sm font-medium">
                              Línea #{idx + 1}
                            </div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => linesFA.remove(idx)}
                              disabled={
                                submitting || linesFA.fields.length <= 1
                              }
                            >
                              Quitar
                            </Button>
                          </div>

                          <div className="flex flex-col gap-3">
                            <FormField
                              control={form.control}
                              name={`lines.${idx}.fromVesselId` as any}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Desde vasija</FormLabel>
                                  <Select
                                    value={field.value ?? "none"}
                                    onValueChange={(v) =>
                                      field.onChange(v === "none" ? null : v)
                                    }
                                    disabled={submitting}
                                  >
                                    <FormControl>
                                      <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Seleccionar..." />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="none">—</SelectItem>
                                      {vessels.map((v) => (
                                        <SelectItem key={v.id} value={v.id}>
                                          <div className="flex w-full flex-col">
                                            <div className="text-sm">
                                              {fmtVesselLabel(v)}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                              Lote: {fmtLotMini(v.currentLot)}
                                            </div>
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name={`lines.${idx}.toVesselId` as any}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Hacia vasija</FormLabel>
                                  <Select
                                    value={field.value ?? "none"}
                                    onValueChange={(v) =>
                                      field.onChange(v === "none" ? null : v)
                                    }
                                    disabled={submitting}
                                  >
                                    <FormControl>
                                      <SelectTrigger className="w-full">
                                        <SelectValue placeholder="Seleccionar..." />
                                      </SelectTrigger>
                                    </FormControl>
                                    <SelectContent>
                                      <SelectItem value="none">—</SelectItem>
                                      {vessels.map((v) => (
                                        <SelectItem key={v.id} value={v.id}>
                                          <div className="flex w-full flex-col">
                                            <div className="text-sm">
                                              {fmtVesselLabel(v)}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                              Lote: {fmtLotMini(v.currentLot)}
                                            </div>
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <FormField
                              control={form.control}
                              name={`lines.${idx}.liters` as any}
                              render={({ field }) => (
                                <FormItem>
                                  <FormLabel>Litros</FormLabel>
                                  <FormControl>
                                    <Input
                                      className="w-full"
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={field.value ?? ""}
                                      disabled={submitting}
                                      onChange={(e) => {
                                        const v = e.target.value;
                                        field.onChange(
                                          v === "" ? null : Number(v),
                                        );
                                      }}
                                    />
                                  </FormControl>
                                  <FormMessage />
                                </FormItem>
                              )}
                            />

                            <div className="text-xs text-muted-foreground">
                              Tip: para <b>TRANSFER</b> completá “Desde” y
                              “Hacia”. Para <b>IN</b> suele ir solo “Hacia”.
                              Para <b>OUT</b> solo “Desde”. Para <b>ADJUST</b>{" "}
                              usá una sola vasija (Desde o Hacia) y litros.
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {showComponents ? (
                  <>
                    <Separator />
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="space-y-0.5">
                          <div className="text-sm font-medium">
                            Componentes (Blend)
                          </div>
                          <div className="text-xs text-muted-foreground">
                            (Lo dejamos para el siguiente paso cuando
                            confirmemos el schema exacto.)
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            componentsFA.append({
                              childLotId: null,
                              liters: null,
                              ratio: null,
                            } as any)
                          }
                          disabled={submitting}
                        >
                          Agregar componente
                        </Button>
                      </div>

                      <div className="rounded-md border p-3 text-sm text-muted-foreground">
                        Por ahora no renderizamos inputs de componentes hasta
                        definir exactamente qué campos exige el back.
                      </div>
                    </div>
                  </>
                ) : null}

                <Separator />

                <div className="flex items-center justify-end gap-2 pb-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={close}
                    disabled={submitting}
                  >
                    Cancelar
                  </Button>

                  <Button
                    type="submit"
                    disabled={submitting || !form.formState.isValid}
                  >
                    {submitting ? "Guardando..." : "Crear movimiento"}
                  </Button>
                </div>
              </form>
            </Form>
          )}
        </div>
      </div>
    </ResponsiveDialog>
  );
}
