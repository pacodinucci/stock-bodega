// ✅ src/features/sectors/components/sector-id-view.tsx
"use client";

import * as React from "react";
import { Plus } from "lucide-react";

import { ViewHeader } from "@/components/view-header";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { useRouteLabelsStore } from "@/store/route-labels-store";

// ✅ dialogs
import { CreateVesselInSectorDialog } from "@/features/vessels/components/create-vessel-in-sector-dialog";
import { VesselDetailsDialog } from "@/features/vessels/components/vessel-details-dialog";

type Sector = {
  id: string;
  name: string;
};

type LotMini = {
  id: string;
  code?: string | null;
  name?: string | null;
};

type Vessel = {
  id: string;
  name: string;
  code?: string | null;
  description?: string | null;
  type?: string | null;

  // ✅ viene normalizado desde el handler /api/vessels (number|null)
  capacityLiters?: number | null;

  // ✅ contenido actual (shape tolerante según handler)
  currentLot?: LotMini | string | null;
  currentWineLot?: LotMini | string | null;
  wineLot?: LotMini | string | null;
  lot?: LotMini | string | null;
  activeLot?: LotMini | string | null;
  activeWineLot?: LotMini | string | null;

  updatedAt?: string | null;
};

type Props = {
  sectorId: string;
};

function buildVesselsUrl(sectorId: string) {
  const qs = new URLSearchParams({ sectorId });
  return `/api/vessels?${qs.toString()}`;
}

function buildSectorUrl(sectorId: string) {
  return `/api/sectors/${sectorId}`;
}

function fmtLotMini(lot?: LotMini | null) {
  if (!lot) return "—";
  const code = lot.code?.trim();
  const name = lot.name?.trim();
  if (code && name) return `${code} · ${name}`;
  if (code) return code;
  if (name) return name;
  return lot.id;
}

// ✅ intenta resolver lote actual desde distintas keys (tolerante)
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

  // puede venir como string id
  if (typeof cand === "string") return { id: cand };

  const id = cand?.id;
  if (!id || typeof id !== "string") return null;

  return {
    id,
    code: cand?.code ?? null,
    name: cand?.name ?? null,
  };
}

const SectorIdView = ({ sectorId }: Props) => {
  const setLabel = useRouteLabelsStore((s) => s.setLabel);

  const [sector, setSector] = React.useState<Sector | null>(null);
  const [items, setItems] = React.useState<Vessel[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [createOpen, setCreateOpen] = React.useState(false);

  // ✅ details modal state
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [selectedVesselId, setSelectedVesselId] = React.useState<string | null>(
    null,
  );

  const refetch = React.useCallback(async () => {
    const vesselsRes = await fetch(buildVesselsUrl(sectorId), {
      cache: "no-store",
      credentials: "include",
    });
    const vesselsPayload = await vesselsRes.json().catch(() => null);

    if (!vesselsRes.ok) {
      throw new Error(
        vesselsPayload?.message ?? "No se pudieron cargar los espacios",
      );
    }

    const list = (vesselsPayload?.data?.items ?? []) as Vessel[];
    setItems(list);
  }, [sectorId]);

  React.useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setError(null);

        const [sectorRes, vesselsRes] = await Promise.all([
          fetch(buildSectorUrl(sectorId), {
            cache: "no-store",
            credentials: "include",
          }),
          fetch(buildVesselsUrl(sectorId), {
            cache: "no-store",
            credentials: "include",
          }),
        ]);

        const sectorPayload = await sectorRes.json().catch(() => null);
        const vesselsPayload = await vesselsRes.json().catch(() => null);

        if (!sectorRes.ok) {
          throw new Error(
            sectorPayload?.message ?? "No se pudo cargar el sector",
          );
        }
        if (!vesselsRes.ok) {
          throw new Error(
            vesselsPayload?.message ?? "No se pudieron cargar los espacios",
          );
        }

        const s = (sectorPayload?.data ?? null) as Sector | null;
        const list = (vesselsPayload?.data?.items ?? []) as Vessel[];

        if (!alive) return;

        setSector(s);
        setItems(list);

        if (s?.name) setLabel(`sector:${sectorId}`, s.name);
      } catch (err: any) {
        if (!alive) return;
        setSector(null);
        setItems([]);
        setError(err?.message ?? "Error cargando datos");
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [sectorId, setLabel]);

  const title = sector?.name ?? "Sector";

  return (
    <div className="space-y-4">
      <ViewHeader
        title={title}
        description="Espacios asociados a este sector"
        actionLabel="Nuevo Espacio"
        actionIcon={<Plus className="h-4 w-4" />}
        onAction={() => setCreateOpen(true)}
      />

      {/* ✅ Crear */}
      <CreateVesselInSectorDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        sectorId={sectorId}
        onCreated={async () => {
          try {
            await refetch();
          } catch (e: any) {
            setError(e?.message ?? "Error refrescando espacios");
          }
        }}
      />

      {/* ✅ Ver / editar inline */}
      <VesselDetailsDialog
        open={detailsOpen}
        onOpenChange={(v) => {
          setDetailsOpen(v);
          if (!v) setSelectedVesselId(null);
        }}
        vesselId={selectedVesselId}
        onSaved={async () => {
          try {
            await refetch();
          } catch (e: any) {
            setError(e?.message ?? "Error refrescando espacios");
          }
        }}
      />

      <Separator />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Espacios</CardTitle>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="rounded-md border p-4 text-sm text-muted-foreground">
              Cargando espacios...
            </div>
          ) : error ? (
            <div className="rounded-md border p-4 text-sm text-destructive">
              {error}
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-md border p-4 text-sm text-muted-foreground">
              Este sector todavía no tiene espacios.
            </div>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[28%]">Nombre</TableHead>
                    <TableHead>Código</TableHead>
                    <TableHead>Tipo</TableHead>
                    {/* ✅ NUEVO */}
                    <TableHead>Contenido</TableHead>
                    <TableHead className="text-right">Capacidad (L)</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {items.map((v) => {
                    const lot = pickCurrentLot(v);
                    return (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium">
                          <div className="min-w-0">
                            <div className="truncate">{v.name}</div>
                            {v.description ? (
                              <div className="truncate text-xs text-muted-foreground">
                                {v.description}
                              </div>
                            ) : null}
                          </div>
                        </TableCell>

                        <TableCell className="text-muted-foreground">
                          {v.code ?? "—"}
                        </TableCell>

                        <TableCell className="text-muted-foreground">
                          {v.type ?? "—"}
                        </TableCell>

                        {/* ✅ contenido */}
                        <TableCell className="text-muted-foreground">
                          <div className="min-w-0">
                            <div className="truncate">{fmtLotMini(lot)}</div>
                            {/* si querés mostrar “Vacío” en vez de — */}
                            {/* {!lot ? <div className="text-xs">Vacío</div> : null} */}
                          </div>
                        </TableCell>

                        <TableCell className="text-right text-muted-foreground">
                          {typeof v.capacityLiters === "number"
                            ? v.capacityLiters
                            : "—"}
                        </TableCell>

                        <TableCell className="text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedVesselId(v.id);
                              setDetailsOpen(true);
                            }}
                          >
                            Ver
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default SectorIdView;
