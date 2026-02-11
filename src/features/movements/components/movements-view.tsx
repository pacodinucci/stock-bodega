// src/features/movements/components/movements-view.tsx
"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import type { MovementDTO } from "../types";
import { listMovements } from "../api";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { CreateMovementDialog } from "./create-movement-dialog";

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

/**
 * Resumen humano para que el listado sea útil.
 * (No depende del type exacto; usa lines/components preview.)
 */
function movementSummary(m: MovementDTO) {
  const l = m.lines?.[0];

  const from = l?.fromVessel
    ? `${l.fromVessel.code} · ${l.fromVessel.name}`
    : (l?.fromVesselId ?? "—");

  const to = l?.toVessel
    ? `${l.toVessel.code} · ${l.toVessel.name}`
    : (l?.toVesselId ?? "—");

  const lot = l?.lot
    ? `${l.lot.code}${l.lot.name ? ` · ${l.lot.name}` : ""}`
    : null;

  const liters = l?.liters != null ? `${fmtNumber(l.liters)} L` : null;

  const parts: string[] = [];

  if (l?.fromVesselId || l?.toVesselId) parts.push(`${from} → ${to}`);
  if (liters) parts.push(liters);
  if (lot) parts.push(lot);

  if (!parts.length && m.components?.length) {
    parts.push(`Blend · ${m.components.length} componentes`);
  }

  return parts.join(" · ") || "Movimiento";
}

/**
 * Lee params desde la URL y los normaliza.
 */
function getFilters(sp: URLSearchParams) {
  const type = sp.get("type") || "all";
  const from = sp.get("from") || "";
  const to = sp.get("to") || "";
  const vesselId = sp.get("vesselId") || "all";
  const q = sp.get("q") || "";

  // paginación simple
  const take = Number(sp.get("take") || "50");
  const skip = Number(sp.get("skip") || "0");

  return {
    type,
    from,
    to,
    vesselId,
    q,
    take: Number.isFinite(take) && take > 0 ? take : 50,
    skip: Number.isFinite(skip) && skip >= 0 ? skip : 0,
  };
}

export function MovementsView() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = React.useMemo(() => getFilters(searchParams), [searchParams]);

  const [loading, setLoading] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const [rows, setRows] = React.useState<MovementDTO[]>([]);
  const [total, setTotal] = React.useState(0);

  // inputs controlados (para mantener UX como wine-lots)
  const [type, setType] = React.useState(filters.type);
  const [from, setFrom] = React.useState(filters.from);
  const [to, setTo] = React.useState(filters.to);
  const [vesselId, setVesselId] = React.useState(filters.vesselId);
  const [q, setQ] = React.useState(filters.q);

  const [openCreate, setOpenCreate] = React.useState(false);

  // sync cuando cambia URL (back/forward)
  React.useEffect(() => {
    setType(filters.type);
    setFrom(filters.from);
    setTo(filters.to);
    setVesselId(filters.vesselId);
    setQ(filters.q);
  }, [filters.type, filters.from, filters.to, filters.vesselId, filters.q]);

  function pushFilters(next: Partial<typeof filters>) {
    const sp = new URLSearchParams(searchParams);

    const nextType = next.type ?? type;
    const nextFrom = next.from ?? from;
    const nextTo = next.to ?? to;
    const nextVesselId = next.vesselId ?? vesselId;
    const nextQ = next.q ?? q;
    const nextTake = next.take ?? filters.take;
    const nextSkip = next.skip ?? 0; // reset al buscar

    if (nextType && nextType !== "all") sp.set("type", nextType);
    else sp.delete("type");

    if (nextFrom) sp.set("from", nextFrom);
    else sp.delete("from");

    if (nextTo) sp.set("to", nextTo);
    else sp.delete("to");

    if (nextVesselId && nextVesselId !== "all")
      sp.set("vesselId", nextVesselId);
    else sp.delete("vesselId");

    if (nextQ) sp.set("q", nextQ);
    else sp.delete("q");

    sp.set("take", String(nextTake));
    sp.set("skip", String(nextSkip));

    router.replace(`${pathname}?${sp.toString()}`);
  }

  const refresh = React.useCallback(async () => {
    setLoading(true);
    setServerError(null);

    const res = await listMovements({
      type: filters.type !== "all" ? filters.type : undefined,
      from: filters.from || undefined,
      to: filters.to || undefined,
      vesselId: filters.vesselId !== "all" ? filters.vesselId : undefined,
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
    filters.type,
    filters.from,
    filters.to,
    filters.vesselId,
    filters.take,
    filters.skip,
  ]);

  React.useEffect(() => {
    refresh();
  }, [refresh]);

  const filtered = React.useMemo(() => {
    const list = Array.isArray(rows) ? rows : [];
    const qq = norm(q);
    if (!qq) return list;

    return list.filter((m) => {
      const hay = norm(
        [
          m.type ?? "",
          m.note ?? "",
          // “searchable” por preview
          ...(m.lines ?? []).flatMap((l) => [
            l.lot?.code ?? "",
            l.lot?.name ?? "",
            l.fromVessel?.code ?? "",
            l.fromVessel?.name ?? "",
            l.toVessel?.code ?? "",
            l.toVessel?.name ?? "",
          ]),
          ...(m.components ?? []).flatMap((c) => [
            c.childLot?.code ?? "",
            c.childLot?.name ?? "",
          ]),
        ].join(" "),
      );
      return hay.includes(qq);
    });
  }, [rows, q]);

  const canPrev = filters.skip > 0;
  const canNext = filters.skip + filters.take < total;

  return (
    <div className="space-y-4 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">Movimientos</h1>
          <p className="text-sm text-muted-foreground">
            Registro de movimientos (filtros por tipo, fecha y vasija).
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar (lote, vessel, nota...)"
            className="w-full sm:w-[320px]"
          />

          <Button
            variant="secondary"
            onClick={() =>
              pushFilters({ q, type, from, to, vesselId, skip: 0 })
            }
          >
            Buscar
          </Button>

          <Button onClick={() => setOpenCreate(true)}>Nuevo movimiento</Button>
        </div>
      </div>

      {/* Filtros “visibles” */}
      <div className="grid grid-cols-1 gap-3 rounded-md border p-3 sm:grid-cols-4">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Tipo</Label>
          <Select value={type} onValueChange={setType}>
            <SelectTrigger>
              <SelectValue placeholder="Todos" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {/* Ajustá estos values a tus enums reales */}
              <SelectItem value="TRANSFER">TRANSFER</SelectItem>
              <SelectItem value="BLEND">BLEND</SelectItem>
              <SelectItem value="ADJUST">ADJUST</SelectItem>
              <SelectItem value="IN">IN</SelectItem>
              <SelectItem value="OUT">OUT</SelectItem>
            </SelectContent>
          </Select>
        </div>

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

        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Vasija</Label>
          {/* Por ahora input simple. Cuando me pases tu endpoint de vessels lo cambiamos por Select con opciones. */}
          <Input
            value={vesselId === "all" ? "" : vesselId}
            onChange={(e) => setVesselId(e.target.value || "all")}
            placeholder="vesselId (opcional)"
          />
        </div>

        <div className="sm:col-span-4 flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() =>
              pushFilters({ type, from, to, vesselId, q, skip: 0 })
            }
          >
            Aplicar filtros
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setType("all");
              setFrom("");
              setTo("");
              setVesselId("all");
              setQ("");
              pushFilters({
                type: "all",
                from: "",
                to: "",
                vesselId: "all",
                q: "",
                skip: 0,
              });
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
                pushFilters({ skip: Math.max(0, filters.skip - filters.take) })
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
              <TableHead className="w-40">Fecha</TableHead>
              <TableHead className="w-32">Tipo</TableHead>
              <TableHead>Resumen</TableHead>
              <TableHead className="w-24 text-right">Líneas</TableHead>
              <TableHead className="w-24 text-right">Comp.</TableHead>
            </TableRow>
          </TableHeader>

          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-sm">
                  Cargando...
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  No hay movimientos para mostrar.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="font-medium">
                    {fmtDateTime(m.occurredAt)}
                  </TableCell>
                  <TableCell>{m.type ?? "—"}</TableCell>
                  <TableCell>{movementSummary(m)}</TableCell>
                  <TableCell className="text-right">
                    {fmtNumber(m.lines?.length ?? 0)}
                  </TableCell>
                  <TableCell className="text-right">
                    {fmtNumber(m.components?.length ?? 0)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <CreateMovementDialog
        open={openCreate}
        onOpenChange={setOpenCreate}
        onCreated={() => refresh()}
      />
    </div>
  );
}
