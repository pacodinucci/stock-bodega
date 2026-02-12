// src/features/bottling/components/create-bottling-dialog.tsx
"use client";

import * as React from "react";
import { createBottling } from "../api";
import type { CreateBottlingArgs } from "../types";

import { ResponsiveDialog } from "@/components/responsive-dialog";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

type LotMiniDTO = {
  id: string;
  code: string;
  name: string | null;
  varietal?: string | null;
  vintage?: number | null;
};

type VesselDTO = {
  id: string;
  name: string;
  code: string;
  type: "TANK" | "BARREL" | "BIN" | "ROOM" | "OTHER";
  capacityLiters: number | null;
  currentLiters: number | null;
  isActive: boolean;

  // ✅ lo usamos para mostrar qué contiene
  currentLotId?: string | null;
  currentLot?: LotMiniDTO | null;
};

function parseNum(raw: string) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

function fmtLiters(n: number) {
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
}

function contentLabel(v: VesselDTO) {
  // Contenido (lote actual)
  if (!v.currentLotId || !v.currentLot) return "Vacío";

  const code = v.currentLot.code;
  const name = v.currentLot.name ? ` · ${v.currentLot.name}` : "";
  const varietal = v.currentLot.varietal ? ` · ${v.currentLot.varietal}` : "";
  const vintage =
    typeof v.currentLot.vintage === "number"
      ? ` · ${v.currentLot.vintage}`
      : "";

  return `Lote: ${code}${name}${varietal}${vintage}`;
}

export function CreateBottlingDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
}) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [vesselsLoading, setVesselsLoading] = React.useState(false);
  const [vesselsError, setVesselsError] = React.useState<string | null>(null);
  const [vessels, setVessels] = React.useState<VesselDTO[]>([]);

  const [fromVesselId, setFromVesselId] = React.useState("");
  const [bottles, setBottles] = React.useState("0");

  // ✅ por ahora solo 750 ml, pero lo dejamos como select para futuro
  const [mlPerBottle, setMlPerBottle] = React.useState("750");

  const [extraLossLiters, setExtraLossLiters] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const selectedVessel = React.useMemo(() => {
    return vessels.find((v) => v.id === fromVesselId) ?? null;
  }, [vessels, fromVesselId]);

  const bottlesNum = Math.max(0, Math.floor(parseNum(bottles)));
  const mlNum = Math.max(0, Math.floor(parseNum(mlPerBottle)));
  const lossNum = extraLossLiters ? Math.max(0, parseNum(extraLossLiters)) : 0;

  const litersBottled = (bottlesNum * mlNum) / 1000;
  const totalOut = litersBottled + lossNum;

  const vesselHas = selectedVessel?.currentLiters ?? null;
  const exceeds =
    vesselHas != null && Number.isFinite(vesselHas)
      ? totalOut > vesselHas + 1e-9
      : false;

  function reset() {
    setError(null);
    setFromVesselId("");
    setBottles("0");
    setMlPerBottle("750");
    setExtraLossLiters("");
    setNotes("");
    setLoading(false);
  }

  // ✅ cargar vessels al abrir (o primera vez)
  React.useEffect(() => {
    if (!open) return;

    let alive = true;

    (async () => {
      try {
        setVesselsLoading(true);
        setVesselsError(null);

        const res = await fetch("/api/vessels", {
          cache: "no-store",
          credentials: "include",
        });

        const payload = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(payload?.message ?? "No se pudieron cargar vasijas");
        }

        const data = payload?.data ?? payload;
        const items = (data?.items ?? []) as VesselDTO[];

        if (!alive) return;

        // orden visual: primero TANK, después resto, por code
        const sorted = [...items].sort((a, b) => {
          const ta = a.type === "TANK" ? 0 : 1;
          const tb = b.type === "TANK" ? 0 : 1;
          if (ta !== tb) return ta - tb;
          return (a.code ?? "").localeCompare(b.code ?? "");
        });

        setVessels(sorted);
      } catch (e: any) {
        if (!alive) return;
        setVessels([]);
        setVesselsError(e?.message ?? "Error cargando vasijas");
      } finally {
        if (alive) setVesselsLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [open]);

  async function onSubmit() {
    setLoading(true);
    setError(null);

    const payload: CreateBottlingArgs = {
      fromVesselId: fromVesselId.trim(),
      mlPerBottle: mlNum, // 750
      bottles: bottlesNum,
      extraLossLiters: extraLossLiters
        ? Math.max(0, parseNum(extraLossLiters))
        : null,
      notes: notes?.trim() ? notes.trim() : null,
    };

    const res = await createBottling(payload);

    if (!res.ok) {
      setError(res.message);
      setLoading(false);
      return;
    }

    setLoading(false);
    onOpenChange(false);
    reset();
    onCreated?.();
  }

  const canSubmit =
    !loading &&
    fromVesselId.trim().length > 0 &&
    bottlesNum > 0 &&
    mlNum > 0 &&
    !exceeds;

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
      title="Nuevo embotellado"
      description="Seleccioná el tanque, definí botellas y merma. Calculamos litros fraccionados automáticamente."
      contentClassName="sm:max-w-[760px]"
    >
      <div className="w-full min-w-0">
        <div className="grid w-full grid-cols-1 gap-3">
          {/* Vessel select */}
          <div className="grid gap-1">
            <Label className="text-xs text-muted-foreground">
              Tanque / vasija de origen
            </Label>

            <Select
              value={fromVesselId || ""}
              onValueChange={(v) => setFromVesselId(v)}
              disabled={vesselsLoading}
            >
              <SelectTrigger className="w-full">
                <SelectValue
                  placeholder={
                    vesselsLoading
                      ? "Cargando vasijas..."
                      : vesselsError
                        ? "Error cargando vasijas"
                        : "Seleccionar vasija"
                  }
                />
              </SelectTrigger>

              <SelectContent>
                {vessels.length === 0 ? (
                  <SelectItem value="__empty" disabled>
                    {vesselsError ? vesselsError : "No hay vasijas"}
                  </SelectItem>
                ) : (
                  vessels.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {v.code} · {v.name}
                          </span>

                          {v.currentLiters != null ? (
                            <span className="text-muted-foreground">
                              ({fmtLiters(v.currentLiters)} L)
                            </span>
                          ) : null}
                        </div>

                        <div className="text-xs text-muted-foreground">
                          {contentLabel(v)}
                        </div>
                      </div>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>

            {vesselsError ? (
              <div className="text-xs text-destructive">{vesselsError}</div>
            ) : null}
          </div>

          {/* Bottles + size */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1 min-w-0">
              <Label className="text-xs text-muted-foreground">Botellas</Label>
              <Input
                value={bottles}
                onChange={(e) => setBottles(e.target.value)}
                inputMode="numeric"
                placeholder="Ej: 600"
                className="w-full"
              />
            </div>

            <div className="grid gap-1 min-w-0">
              <Label className="text-xs text-muted-foreground">
                Tamaño de botella
              </Label>
              <Select value={mlPerBottle} onValueChange={setMlPerBottle}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Seleccionar tamaño" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="750">750 ml</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Merma */}
          <div className="grid gap-1">
            <Label className="text-xs text-muted-foreground">
              Merma (litros) (opcional)
            </Label>
            <Input
              value={extraLossLiters}
              onChange={(e) => setExtraLossLiters(e.target.value)}
              inputMode="decimal"
              placeholder="0"
              className="w-full"
            />
          </div>

          {/* Calculated */}
          <div className="rounded-md border p-3 text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <div>
                <span className="text-muted-foreground">
                  Litros a botellas:
                </span>{" "}
                <span className="font-medium">
                  {fmtLiters(litersBottled)} L
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Total salida:</span>{" "}
                <span className="font-medium">{fmtLiters(totalOut)} L</span>
              </div>
              {selectedVessel?.currentLiters != null ? (
                <div>
                  <span className="text-muted-foreground">Disponible:</span>{" "}
                  <span className="font-medium">
                    {fmtLiters(selectedVessel.currentLiters)} L
                  </span>
                </div>
              ) : null}
            </div>

            {exceeds ? (
              <div className="mt-2 text-sm text-destructive">
                La salida ({fmtLiters(totalOut)} L) excede lo disponible en la
                vasija.
              </div>
            ) : null}
          </div>

          {/* Notes */}
          <div className="grid gap-1">
            <Label className="text-xs text-muted-foreground">Nota</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opcional"
              className="min-h-[96px]"
            />
          </div>

          {error ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-sm">
              {error}
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancelar
            </Button>

            <Button onClick={onSubmit} disabled={!canSubmit}>
              {loading ? "Creando..." : "Crear embotellado"}
            </Button>
          </div>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
