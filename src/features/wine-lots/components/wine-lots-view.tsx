// src/features/wine-lots/components/wine-lots-view.tsx

"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import type { WineLotDTO, WineLotsPreference } from "../types";
import { isWineLotActive, listWineLots } from "../api";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { CreateWineLotDialog } from "./create-wine-lot-dialog";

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

function norm(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}

function getPreference(sp: URLSearchParams): WineLotsPreference {
  const raw = sp.get("status");
  if (raw === "active" || raw === "all") return raw;
  return "active";
}

export function WineLotsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const preference = React.useMemo(
    () => getPreference(searchParams),
    [searchParams],
  );

  const onlyActive = preference === "active";

  const [loading, setLoading] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [rows, setRows] = React.useState<WineLotDTO[]>([]);
  const [q, setQ] = React.useState("");

  console.log(rows);

  const [openCreate, setOpenCreate] = React.useState(false);

  const refresh = React.useCallback(async () => {
    setLoading(true);
    setServerError(null);

    const res = await listWineLots();

    if (!res.ok) {
      setRows([]);
      setServerError(res.message);
      setLoading(false);
      return;
    }

    setRows(Array.isArray(res.data) ? res.data : []);
    setLoading(false);
  }, []);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  const filtered = React.useMemo(() => {
    const list = Array.isArray(rows) ? rows : [];
    const qq = norm(q);

    const byStatus = list.filter((lot) => {
      if (!onlyActive) return true;
      return isWineLotActive(lot);
    });

    if (!qq) return byStatus;

    return byStatus.filter((lot) => {
      const hay = norm(
        [
          lot.name ?? "",
          lot.code ?? "",
          lot.origin ?? "",
          lot.varietal ?? "",
          lot.harvestYear ?? "",
          lot.currentVessel?.name ?? "",
          lot.currentVessel?.code ?? "",
        ].join(" "),
      );
      return hay.includes(qq);
    });
  }, [rows, q, onlyActive]);

  function setOnlyActive(next: boolean) {
    const sp = new URLSearchParams(searchParams);
    sp.set("status", next ? "active" : "all");
    router.replace(`${pathname}?${sp.toString()}`);
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Lotes de Vino</h1>
          <p className="text-sm text-muted-foreground">
            Listado de lotes (solo activos o todos).
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre, código, vessel..."
            className="w-full sm:w-[320px]"
          />

          <div className="flex items-center gap-2 rounded-md border px-3 py-2">
            <Switch
              id="only-active"
              checked={onlyActive}
              onCheckedChange={setOnlyActive}
            />
            <Label htmlFor="only-active" className="text-sm">
              Solo activos
            </Label>
          </div>

          <Button onClick={() => setOpenCreate(true)}>Nuevo lote</Button>
        </div>
      </div>

      {serverError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {serverError}
        </div>
      ) : null}

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-30">Código</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead className="w-30">Estado</TableHead>
              <TableHead className="w-50">Ubicación</TableHead>
              <TableHead className="w-35 text-right">Litros</TableHead>
              <TableHead className="w-45">Actualizado</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-sm">
                  Cargando...
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  No hay wine-lots para mostrar.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((lot) => {
                const active = isWineLotActive(lot);

                const liters =
                  lot.currentLiters ?? lot.liters ?? (null as number | null);

                const vesselLabel = lot.currentVessel
                  ? `${lot.currentVessel.code} · ${lot.currentVessel.name}`
                  : lot.currentVesselId
                    ? lot.currentVesselId
                    : "—";

                return (
                  <TableRow key={lot.id}>
                    <TableCell className="font-medium">
                      {lot.code ?? "—"}
                    </TableCell>
                    <TableCell>{lot.name ?? "—"}</TableCell>
                    <TableCell>
                      <span
                        className={
                          active
                            ? "rounded-md bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-700"
                            : "rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground"
                        }
                      >
                        {active ? "Activo" : "No activo"}
                      </span>
                    </TableCell>
                    <TableCell>{vesselLabel}</TableCell>
                    <TableCell className="text-right">
                      {fmtNumber(liters)}
                    </TableCell>
                    <TableCell>{fmtDateTime(lot.updatedAt)}</TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <CreateWineLotDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        onCreated={() => {
          // refresca tabla al crear
          refresh();
        }}
      />
    </div>
  );
}
