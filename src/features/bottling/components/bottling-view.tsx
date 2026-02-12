// src/features/bottling/components/bottling-view.tsx
"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { listBottling } from "../api";
import type { FinishedGoodBatchDTO } from "../types";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { CreateBottlingDialog } from "./create-bottling-dialog";
import { BottlingDetailDialog } from "./bottling-detail-dialog";

function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-AR");
}

function getFilters(sp: URLSearchParams) {
  const from = sp.get("from") || "";
  const to = sp.get("to") || "";
  const finishedGoodId = sp.get("finishedGoodId") || "";

  const take = Number(sp.get("take") || "50");
  const skip = Number(sp.get("skip") || "0");

  return {
    from,
    to,
    finishedGoodId,
    take: Number.isFinite(take) && take > 0 ? take : 50,
    skip: Number.isFinite(skip) && skip >= 0 ? skip : 0,
  };
}

export function BottlingView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = React.useMemo(() => getFilters(searchParams), [searchParams]);

  const [loading, setLoading] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const [rows, setRows] = React.useState<FinishedGoodBatchDTO[]>([]);
  const [total, setTotal] = React.useState(0);

  const [from, setFrom] = React.useState(filters.from);
  const [to, setTo] = React.useState(filters.to);
  const [finishedGoodId, setFinishedGoodId] = React.useState(
    filters.finishedGoodId,
  );

  const [openCreate, setOpenCreate] = React.useState(false);

  // ✅ detalle en modal
  const [openDetail, setOpenDetail] = React.useState(false);
  const [selectedBatchId, setSelectedBatchId] = React.useState<string | null>(
    null,
  );

  React.useEffect(() => {
    setFrom(filters.from);
    setTo(filters.to);
    setFinishedGoodId(filters.finishedGoodId);
  }, [filters.from, filters.to, filters.finishedGoodId]);

  function pushFilters(next: Partial<typeof filters>) {
    const sp = new URLSearchParams(searchParams);

    const nextFrom = next.from ?? from;
    const nextTo = next.to ?? to;
    const nextFinishedGoodId = next.finishedGoodId ?? finishedGoodId;
    const nextTake = next.take ?? filters.take;
    const nextSkip = next.skip ?? 0;

    if (nextFrom) sp.set("from", nextFrom);
    else sp.delete("from");

    if (nextTo) sp.set("to", nextTo);
    else sp.delete("to");

    if (nextFinishedGoodId) sp.set("finishedGoodId", nextFinishedGoodId);
    else sp.delete("finishedGoodId");

    sp.set("take", String(nextTake));
    sp.set("skip", String(nextSkip));

    router.replace(`${pathname}?${sp.toString()}`);
  }

  const refresh = React.useCallback(async () => {
    setLoading(true);
    setServerError(null);

    const res = await listBottling({
      finishedGoodId: filters.finishedGoodId || undefined,
      from: filters.from || undefined,
      to: filters.to || undefined,
      take: filters.take,
      skip: filters.skip,
    });

    if (!res.ok) {
      setRows([]);
      setTotal(0);
      setServerError(res.message);
      setLoading(false);
      return;
    }

    setRows(Array.isArray(res.data.items) ? res.data.items : []);
    setTotal(res.data.total ?? 0);
    setLoading(false);
  }, [
    filters.finishedGoodId,
    filters.from,
    filters.to,
    filters.take,
    filters.skip,
  ]);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  const canPrev = filters.skip > 0;
  const canNext = filters.skip + filters.take < total;

  function openBatch(id: string) {
    setSelectedBatchId(id);
    setOpenDetail(true);
  }

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Botellas</h1>
          <p className="text-sm text-muted-foreground">
            Batches de producto terminado (stock + trazabilidad al lote/tanque).
          </p>
        </div>

        <div className="flex gap-2">
          <Button onClick={() => setOpenCreate(true)}>Nuevo embotellado</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-4">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Desde</Label>
          <Input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Hasta</Label>
          <Input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>

        <div className="space-y-1 sm:col-span-2">
          <Label className="text-xs text-muted-foreground">
            finishedGoodId (opcional)
          </Label>
          <Input
            value={finishedGoodId}
            onChange={(e) => setFinishedGoodId(e.target.value)}
            placeholder="Filtrar por producto terminado"
          />
        </div>

        <div className="sm:col-span-4 flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => pushFilters({ from, to, finishedGoodId, skip: 0 })}
          >
            Aplicar filtros
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setFrom("");
              setTo("");
              setFinishedGoodId("");
              pushFilters({ from: "", to: "", finishedGoodId: "", skip: 0 });
            }}
          >
            Limpiar
          </Button>

          <div className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
            <span>
              {Math.min(filters.skip + 1, total)}–
              {Math.min(filters.skip + filters.take, total)} de {total}
            </span>

            <Button
              size="sm"
              variant="outline"
              disabled={!canPrev || loading}
              onClick={() =>
                pushFilters({
                  skip: Math.max(0, filters.skip - filters.take),
                })
              }
            >
              Anterior
            </Button>

            <Button
              size="sm"
              variant="outline"
              disabled={!canNext || loading}
              onClick={() => pushFilters({ skip: filters.skip + filters.take })}
            >
              Siguiente
            </Button>
          </div>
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
              <TableHead className="w-44">Fecha</TableHead>
              <TableHead className="w-40">Batch</TableHead>
              <TableHead>Producto</TableHead>
              <TableHead className="w-24 text-right">Botellas</TableHead>
              <TableHead className="w-28 text-right">Disp.</TableHead>
              <TableHead className="w-56">Origen</TableHead>
              <TableHead className="w-28" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-sm">
                  Cargando...
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  No hay batches para mostrar.
                </TableCell>
              </TableRow>
            ) : (
              rows.map((b) => {
                const fg = b.finishedGood;
                const stock = b.stock;

                // origen: primera line con fromVessel y batchId
                const srcLine =
                  (b.movementLines ?? []).find(
                    (l) => l.fromVesselId && l.finishedGoodBatchId,
                  ) ?? (b.movementLines ?? [])[0];

                const origin = srcLine?.fromVessel
                  ? `${srcLine.fromVessel.code} · ${srcLine.fromVessel.name}`
                  : "—";

                return (
                  <TableRow key={b.id}>
                    <TableCell className="font-medium">
                      {fmtDateTime(b.bottledAt)}
                    </TableCell>

                    <TableCell>{b.code}</TableCell>

                    <TableCell>
                      {fg
                        ? `${fg.sku} · ${fg.name} (${fg.mlPerBottle}ml)`
                        : b.finishedGoodId}
                    </TableCell>

                    <TableCell className="text-right">{b.bottles}</TableCell>
                    <TableCell className="text-right">
                      {stock ? stock.bottlesAvailable : "—"}
                    </TableCell>

                    <TableCell>{origin}</TableCell>

                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openBatch(b.id)}
                      >
                        Ver
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      <CreateBottlingDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        onCreated={() => refresh()}
      />

      <BottlingDetailDialog
        open={openDetail}
        onOpenChange={(v) => {
          setOpenDetail(v);
          if (!v) setSelectedBatchId(null);
        }}
        batchId={selectedBatchId}
      />
    </div>
  );
}
