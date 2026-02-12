// src/features/bottling/components/bottling-detail-dialog.tsx
"use client";

import * as React from "react";
import { getBottlingBatch } from "../api";
import type { FinishedGoodBatchDTO } from "../types";

import { ResponsiveDialog } from "@/components/responsive-dialog";
import { Button } from "@/components/ui/button";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  batchId: string | null;
};

function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("es-AR");
}

function fmtLotLabel(lot?: { code: string; name: string | null } | null) {
  if (!lot) return null;
  return `${lot.code}${lot.name ? ` · ${lot.name}` : ""}`;
}

export function BottlingDetailDialog({ open, onOpenChange, batchId }: Props) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [batch, setBatch] = React.useState<FinishedGoodBatchDTO | null>(null);

  React.useEffect(() => {
    let alive = true;

    async function load() {
      if (!open || !batchId) {
        setBatch(null);
        setError(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setBatch(null);

      const res = await getBottlingBatch(batchId);

      if (!alive) return;

      if (!res.ok) {
        setError(res.message);
        setBatch(null);
        setLoading(false);
        return;
      }

      setBatch(res.data);
      setLoading(false);
    }

    load();

    return () => {
      alive = false;
    };
  }, [open, batchId]);

  const fg = batch?.finishedGood;
  const stock = batch?.stock;

  // ✅ lote asociado al batch (ideal: la línea que apunta a ESTE batch)
  const batchLot =
    (batch?.movementLines ?? []).find(
      (l) => l.finishedGoodBatchId === batch?.id,
    )?.lot ??
    // fallback defensivo si no vino finishedGoodBatchId en las líneas
    (batch?.movementLines ?? [])[0]?.lot ??
    null;

  const batchLotLabel = fmtLotLabel(batchLot);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={batch ? `Batch ${batch.code}` : "Detalle de embotellado"}
      description={
        batch
          ? `${fmtDateTime(batch.bottledAt)} · ${
              fg ? `${fg.sku} · ${fg.name}` : batch.finishedGoodId
            }`
          : "Detalle del batch y trazabilidad"
      }
      contentClassName="sm:max-w-[800px]"
    >
      <div className="w-full sm:w-190 max-w-full">
        {loading ? (
          <div className="py-8 text-sm text-muted-foreground">Cargando...</div>
        ) : error ? (
          <div className="space-y-3">
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm">
              {error}
            </div>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        ) : !batch ? (
          <div className="py-8 text-sm text-muted-foreground">Sin datos.</div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-md border p-3 text-sm">
              <div className="grid gap-1">
                <div>
                  <span className="text-muted-foreground">Producto:</span>{" "}
                  {fg ? `${fg.name} (${fg.mlPerBottle}ml) · ${fg.sku}` : "—"}
                </div>

                {/* ✅ NUEVO: vino/lote asociado al embotellado */}
                <div>
                  <span className="text-muted-foreground">Vino:</span>{" "}
                  {batchLotLabel ?? "—"}
                </div>

                <div>
                  <span className="text-muted-foreground">Botellas:</span>{" "}
                  {batch.bottles}
                  {stock ? (
                    <>
                      {" "}
                      · <span className="text-muted-foreground">
                        Stock:
                      </span>{" "}
                      {stock.bottlesAvailable}
                    </>
                  ) : null}
                </div>
                <div>
                  <span className="text-muted-foreground">Cajas:</span>{" "}
                  {batch.boxes ?? "—"}
                </div>
                <div>
                  <span className="text-muted-foreground">Notas:</span>{" "}
                  {batch.notes ?? "—"}
                </div>
              </div>
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tanque origen</TableHead>
                    <TableHead>Lote</TableHead>
                    <TableHead className="w-28 text-right">Litros</TableHead>
                    <TableHead className="w-24 text-right">Batch</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {(batch.movementLines ?? []).length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="py-10 text-center text-sm text-muted-foreground"
                      >
                        No hay líneas asociadas.
                      </TableCell>
                    </TableRow>
                  ) : (
                    (batch.movementLines ?? []).map((l) => (
                      <TableRow key={l.id}>
                        <TableCell>
                          {l.fromVessel
                            ? `${l.fromVessel.code} · ${l.fromVessel.name}`
                            : "—"}
                        </TableCell>
                        <TableCell>
                          {l.lot
                            ? `${l.lot.code}${l.lot.name ? ` · ${l.lot.name}` : ""}`
                            : l.lotId}
                        </TableCell>
                        <TableCell className="text-right">{l.liters}</TableCell>
                        <TableCell className="text-right">
                          {l.finishedGoodBatchId ? "sí" : "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            <div className="flex justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cerrar
              </Button>
            </div>
          </div>
        )}
      </div>
    </ResponsiveDialog>
  );
}
