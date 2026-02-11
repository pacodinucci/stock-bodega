"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";
import type { z } from "zod";

import { VesselCreateSchema } from "@/lib/validators/vessel";

import { ResponsiveDialog } from "@/components/responsive-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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

type VesselFormValues = z.infer<typeof VesselCreateSchema>;

type VesselDTO = {
  id: string;
  name: string;
  code: string;
  type: "TANK" | "BARREL" | "BIN" | "ROOM" | "OTHER";
  capacityLiters: number | null;
  currentLiters: number | null;
  isActive: boolean;
  sectorId: string | null;
  sector?: { id: string; name: string } | null;

  // contenido
  currentLotId: string | null;
  currentLot?: any | null;

  updatedAt: string;
};

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  vesselId: string | null;
  onSaved?: () => void; // refetch tabla del sector
};

function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-AR");
}

function fmtNumber(n: number | null | undefined) {
  if (n === null || n === undefined) return "—";
  if (!Number.isFinite(n)) return "—";
  return String(n);
}

/**
 * Arma un label "humano" del lote, usando los campos que existan.
 * No rompe si currentLot viene con otra forma (any).
 */
function getLotDisplay(lot: any, fallbackId?: string | null) {
  if (!lot) return fallbackId ?? null;

  // nombres típicos posibles (ajustá si tu WineLot tiene otros)
  const name = lot?.name ?? lot?.lotName ?? lot?.title ?? null;
  const code = lot?.code ?? lot?.lotCode ?? lot?.identifier ?? null;

  // extras opcionales (si existen)
  const wineName = lot?.wineName ?? lot?.wine ?? lot?.productName ?? null;
  const varietal = lot?.varietal ?? lot?.variety ?? null;
  const vintageYear =
    lot?.vintageYear ?? lot?.vintage ?? lot?.harvestYear ?? null;

  const parts: string[] = [];

  // Prioridad: un nombre explícito
  if (name) parts.push(String(name));

  // Si no hay name, usar wineName/varietal/vintage para algo descriptivo
  if (!name) {
    if (wineName) parts.push(String(wineName));
    if (varietal) parts.push(String(varietal));
    if (vintageYear) parts.push(String(vintageYear));
  }

  let label = parts.filter(Boolean).join(" · ");

  // Adjuntar código si existe y no está ya incluido
  if (code) {
    const codeStr = String(code);
    if (!label) label = codeStr;
    else label = `${label} (${codeStr})`;
  }

  return label || (fallbackId ?? null);
}

function getContentSummary(v: VesselDTO) {
  const liters = v.currentLiters ?? null;

  const lotLabel = v.currentLot
    ? getLotDisplay(v.currentLot, v.currentLotId)
    : v.currentLotId
      ? v.currentLotId
      : null;

  // si no hay lote y litros es null/0 → vacío
  if (!lotLabel && (!liters || liters === 0)) return "Vacío";

  if (!lotLabel) return "Contenido no identificado";

  return `Lote: ${lotLabel}`;
}

export function VesselDetailsDialog({
  open,
  onOpenChange,
  vesselId,
  onSaved,
}: Props) {
  const [loading, setLoading] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [vessel, setVessel] = React.useState<VesselDTO | null>(null);

  // edit mode (inline)
  const [isEditing, setIsEditing] = React.useState(false);

  const form = useForm<VesselFormValues>({
    resolver: zodResolver(
      VesselCreateSchema,
    ) as unknown as Resolver<VesselFormValues>,
    defaultValues: {
      name: "",
      code: "",
      type: "TANK",
      capacityLiters: null,
      sectorId: null,
      isActive: true,
    },
    mode: "onChange",
  });

  // cargar vessel cuando abre/cambia id
  React.useEffect(() => {
    let alive = true;

    if (!open || !vesselId) return;

    (async () => {
      try {
        setLoading(true);
        setServerError(null);
        setIsEditing(false);

        const res = await fetch(`/api/vessels/${vesselId}`, {
          cache: "no-store",
          credentials: "include",
        });
        const json = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(json?.message ?? "No se pudo cargar el espacio");
        }

        const v = (json?.data ?? json) as VesselDTO;

        if (!alive) return;

        setVessel(v);

        // preload form para cuando toque editar
        form.reset({
          name: v.name ?? "",
          code: v.code ?? "",
          type: v.type ?? "TANK",
          capacityLiters: v.capacityLiters ?? null,
          sectorId: v.sectorId ?? null,
          isActive: v.isActive ?? true,
        });
      } catch (e: any) {
        if (!alive) return;
        setVessel(null);
        setServerError(e?.message ?? "Error cargando");
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [open, vesselId, form]);

  function close() {
    onOpenChange(false);
    setIsEditing(false);
    setServerError(null);
    setVessel(null);
  }

  function startEdit() {
    if (!vessel) return;
    setServerError(null);
    setIsEditing(true);
  }

  function cancelEdit() {
    if (!vessel) return;
    setServerError(null);
    setIsEditing(false);
    form.reset({
      name: vessel.name ?? "",
      code: vessel.code ?? "",
      type: vessel.type ?? "TANK",
      capacityLiters: vessel.capacityLiters ?? null,
      sectorId: vessel.sectorId ?? null,
      isActive: vessel.isActive ?? true,
    });
  }

  async function onSubmit(values: VesselFormValues) {
    if (!vesselId) return;

    setSubmitting(true);
    setServerError(null);

    const payload = {
      name: values.name.trim(),
      code: values.code.trim().toUpperCase(),
      type: values.type,
      capacityLiters: values.capacityLiters ?? null,
      isActive: values.isActive ?? true,
    };

    const res = await fetch(`/api/vessels/${vesselId}`, {
      method: "PATCH",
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

      setServerError(json?.message ?? "No se pudo guardar");
      setSubmitting(false);
      return;
    }

    const updated = (json?.data ?? json) as VesselDTO;
    setVessel(updated);

    setIsEditing(false);
    setSubmitting(false);

    onSaved?.();
  }

  const uiTitle = vessel?.name ? `Espacio: ${vessel.name}` : "Espacio";

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(v) => {
        if (!v) close();
        else onOpenChange(true);
      }}
      title={uiTitle}
      description="Detalle del espacio"
    >
      {loading ? (
        <div className="rounded-md border p-4 text-sm text-muted-foreground">
          Cargando...
        </div>
      ) : serverError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {serverError}
        </div>
      ) : !vessel ? (
        <div className="rounded-md border p-4 text-sm text-muted-foreground">
          No se encontró el espacio.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Vista rápida */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-md border p-3">
              <div className="text-xs text-muted-foreground">Código</div>
              <div className="text-sm font-medium">{vessel.code ?? "—"}</div>
            </div>
            <div className="rounded-md border p-3">
              <div className="text-xs text-muted-foreground">Sector</div>
              <div className="text-sm font-medium">
                {vessel.sector?.name ?? "—"}
              </div>
            </div>
            <div className="rounded-md border p-3">
              <div className="text-xs text-muted-foreground">
                Última actualización
              </div>
              <div className="text-sm font-medium">
                {fmtDateTime(vessel.updatedAt)}
              </div>
            </div>
          </div>

          {/* Contenido actual */}
          <div className="rounded-md border p-3">
            <div className="text-sm font-medium">Contenido actual</div>

            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {/* ✅ NUEVO: Qué contiene (humano) */}
              <div className="sm:col-span-2">
                <div className="text-xs text-muted-foreground">
                  Qué contiene
                </div>
                <div className="text-sm font-medium">
                  {getContentSummary(vessel)}
                </div>
              </div>

              <div>
                <div className="text-xs text-muted-foreground">
                  Litros actuales
                </div>
                <div className="text-sm">{fmtNumber(vessel.currentLiters)}</div>
              </div>

              <div>
                <div className="text-xs text-muted-foreground">
                  Capacidad (L)
                </div>
                <div className="text-sm">
                  {fmtNumber(vessel.capacityLiters)}
                </div>
              </div>
            </div>
          </div>

          <Separator />

          {/* Edición inline */}
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium">Características</div>

            {!isEditing ? (
              <Button variant="outline" size="sm" onClick={startEdit}>
                Editar
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={cancelEdit}
                  disabled={submitting}
                >
                  Cancelar
                </Button>
                <Button
                  size="sm"
                  onClick={form.handleSubmit(onSubmit)}
                  disabled={submitting || !form.formState.isValid}
                >
                  {submitting ? "Guardando..." : "Guardar"}
                </Button>
              </div>
            )}
          </div>

          <Form {...form}>
            <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>Nombre</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Espacio 01"
                          {...field}
                          disabled={!isEditing || submitting}
                        />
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
                        <Input
                          placeholder="E01"
                          {...field}
                          disabled={!isEditing || submitting}
                        />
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
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                        disabled={!isEditing || submitting}
                      >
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
                          disabled={!isEditing || submitting}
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
                        <FormLabel>Activo</FormLabel>
                        <div className="text-xs text-muted-foreground">
                          Si está desactivado, no se podrá usar en movimientos.
                        </div>
                      </div>
                      <FormControl>
                        <Switch
                          checked={!!field.value}
                          onCheckedChange={field.onChange}
                          disabled={!isEditing || submitting}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <button type="submit" className="hidden" />
            </form>
          </Form>
        </div>
      )}
    </ResponsiveDialog>
  );
}
