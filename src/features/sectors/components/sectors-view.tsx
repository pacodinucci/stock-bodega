// ✅ src/features/sectors/components/sectors-view.tsx
"use client";

import * as React from "react";
import Link from "next/link";
import { Plus, Warehouse } from "lucide-react";

import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ResponsiveDialog } from "@/components/responsive-dialog";

import { ViewHeader } from "@/components/view-header";

// ✅ form modularizado
import {
  SectorsForm,
  type CreateSectorPayload,
  type SectorFormSubmitResult,
} from "@/features/sectors/components/sectors-form";

// ✅ breadcrumb labels (para que muestre nombre en vez de id)
import { useRouteLabelsStore } from "@/store/route-labels-store";

type Sector = {
  id: string;
  name: string;
  code?: string;
  description?: string | null;
};

export function SectorsView() {
  const [sectors, setSectors] = React.useState<Sector[]>([]);
  const [loading, setLoading] = React.useState(true);

  const [open, setOpen] = React.useState(false);
  const [listError, setListError] = React.useState<string | null>(null);

  const setLabels = useRouteLabelsStore((s) => s.setLabels);
  const setLabel = useRouteLabelsStore((s) => s.setLabel);

  // ✅ GET real
  React.useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setLoading(true);
        setListError(null);

        const res = await fetch("/api/sectors", {
          cache: "no-store",
          credentials: "include",
        });

        const payload = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(
            payload?.message ?? "No se pudieron cargar los sectores",
          );
        }

        const items = (payload?.data?.items ?? []) as Sector[];

        if (!alive) return;

        setSectors(items);

        // ✅ guardamos labels para breadcrumb: sector:<id> => <name>
        const map: Record<string, string> = {};
        for (const s of items) map[`sector:${s.id}`] = s.name;
        setLabels(map);
      } catch (err: any) {
        if (!alive) return;
        setSectors([]);
        setListError(err?.message ?? "Error cargando sectores");
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [setLabels]);

  async function handleCreateSector(
    payload: CreateSectorPayload,
  ): Promise<SectorFormSubmitResult> {
    try {
      const res = await fetch("/api/sectors", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);

      if (res.status === 401) {
        return {
          ok: false,
          field: "name",
          message: "No autorizado. Reingresá.",
        };
      }

      if (res.status === 403) {
        return {
          ok: false,
          field: "name",
          message: "No tenés permisos para crear sectores.",
        };
      }

      if (res.status === 409) {
        return {
          ok: false,
          field: "code",
          message: data?.message ?? "Ya existe un sector con ese código.",
        };
      }

      if (!res.ok) {
        return {
          ok: false,
          field: "name",
          message: data?.message ?? "No se pudo crear el sector",
        };
      }

      const created = data?.data as Sector | undefined;
      if (!created?.id) {
        return {
          ok: false,
          field: "name",
          message: "Respuesta inválida del servidor.",
        };
      }

      setSectors((prev) => [created, ...prev]);

      // ✅ actualizamos breadcrumb label inmediatamente
      setLabel(`sector:${created.id}`, created.name);

      setOpen(false);
      return { ok: true };
    } catch (e: any) {
      return {
        ok: false,
        field: "name",
        message: e?.message ?? "No se pudo crear el sector",
      };
    }
  }

  return (
    <div className="space-y-4">
      <ViewHeader
        title="Sectores"
        description="Elegí un sector para ver el stock o creá uno nuevo"
        actionLabel="Nuevo sector"
        actionIcon={<Plus className="h-4 w-4" />}
        onAction={() => setOpen(true)}
      />

      <Separator />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Listado de sectores</CardTitle>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="rounded-md border p-4 text-sm text-muted-foreground">
              Cargando sectores...
            </div>
          ) : sectors.length === 0 ? (
            <div className="space-y-2">
              {listError ? (
                <div className="rounded-md border p-4 text-sm text-destructive">
                  {listError}
                </div>
              ) : (
                <div className="rounded-md border p-4 text-sm text-muted-foreground">
                  No hay sectores creados todavía.
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {sectors.map((sector) => (
                <Link
                  key={sector.id}
                  href={`/sectors/${sector.id}`}
                  className="group rounded-lg border p-4 transition hover:bg-accent"
                >
                  <div className="flex items-center gap-2">
                    <Warehouse className="h-4 w-4 text-muted-foreground group-hover:text-foreground" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">
                        {sector.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        Ver stock del sector
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ResponsiveDialog
        title="Crear sector"
        description="Los sectores organizan el stock de vinos"
        open={open}
        onOpenChange={setOpen}
      >
        <SectorsForm
          submitLabel="Crear sector"
          onSubmit={handleCreateSector}
          onCancel={() => setOpen(false)}
        />
      </ResponsiveDialog>
    </div>
  );
}
