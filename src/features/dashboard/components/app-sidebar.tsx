"use client";

import * as React from "react";
import {
  Layers,
  ChevronDown,
  ArrowLeftRight,
  BottleWine,
  Grape,
  FlaskConical, // ✅ icono que no se estaba usando -> lo usamos para "Analisis"
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

// ✅ tu user button
import { BackofficeUserButton } from "./user-button";

type Sector = { id: string; name: string };

function isActivePath(pathname: string, href: string) {
  if (pathname === href) return true;
  if (href !== "/" && pathname.startsWith(href + "/")) return true;
  return false;
}

export function AppSidebar() {
  const pathname = usePathname();

  const [sectors, setSectors] = React.useState<Sector[]>([]);
  const [loadingSectors, setLoadingSectors] = React.useState(true);
  const [sectorsError, setSectorsError] = React.useState<string | null>(null);

  const [openSectors, setOpenSectors] = React.useState(true);

  // ✅ traer sectores reales desde la API
  React.useEffect(() => {
    let alive = true;

    (async () => {
      try {
        setLoadingSectors(true);
        setSectorsError(null);

        const res = await fetch("/api/sectors", {
          cache: "no-store",
          credentials: "include",
        });

        const payload = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(payload?.message ?? "No se pudieron cargar sectores");
        }

        const items = (payload?.data?.items ??
          payload?.items ??
          []) as Sector[];

        if (alive) setSectors(items);
      } catch (err: any) {
        if (!alive) return;
        setSectors([]);
        setSectorsError(err?.message ?? "Error cargando sectores");
      } finally {
        if (alive) setLoadingSectors(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, []);

  const sectorsActive =
    isActivePath(pathname, "/sectors") ||
    sectors.some((s) => isActivePath(pathname, `/sectors/${s.id}`));

  const wineLotsActive = isActivePath(pathname, "/wine-lots");
  const movementsActive = isActivePath(pathname, "/movements");
  const bottlingActive = isActivePath(pathname, "/bottling");

  // ✅ NUEVO: Analisis
  const analysisActive = isActivePath(pathname, "/analysis");

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="px-3 py-2">
        <div className="flex items-center gap-2 px-2 py-2">
          <div className="h-8 w-8 rounded-md bg-primary/10" />
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold">Bodega</div>
            <div className="truncate text-xs text-muted-foreground">
              Dashboard
            </div>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Gestión</SidebarGroupLabel>

          <SidebarGroupContent>
            <SidebarMenu>
              {/* Sectores con submenu */}
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => setOpenSectors((v) => !v)}
                  isActive={sectorsActive}
                >
                  <Layers className="h-4 w-4" />
                  <span>Sectores</span>
                  <ChevronDown
                    className={`ml-auto h-4 w-4 transition-transform ${
                      openSectors ? "rotate-180" : ""
                    }`}
                  />
                </SidebarMenuButton>

                {openSectors && (
                  <div className="mt-1 space-y-1 pl-8">
                    {/* General */}
                    <Link
                      href="/sectors"
                      className={[
                        "block rounded-md px-2 py-1 text-sm",
                        isActivePath(pathname, "/sectors")
                          ? "bg-accent text-accent-foreground"
                          : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                      ].join(" ")}
                    >
                      General
                    </Link>

                    {loadingSectors ? (
                      <div className="px-2 py-1 text-xs text-muted-foreground">
                        Cargando sectores...
                      </div>
                    ) : sectorsError ? (
                      <div className="px-2 py-1 text-xs text-destructive">
                        {sectorsError}
                      </div>
                    ) : sectors.length === 0 ? (
                      <div className="px-2 py-1 text-xs text-muted-foreground">
                        No hay sectores
                      </div>
                    ) : (
                      sectors.map((s) => {
                        const active = isActivePath(
                          pathname,
                          `/sectors/${s.id}`,
                        );

                        return (
                          <Link
                            key={s.id}
                            href={`/sectors/${s.id}`}
                            className={[
                              "block rounded-md px-2 py-1 text-sm",
                              active
                                ? "bg-accent text-accent-foreground"
                                : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                            ].join(" ")}
                          >
                            {s.name}
                          </Link>
                        );
                      })
                    )}
                  </div>
                )}
              </SidebarMenuItem>

              {/* Wine Lots */}
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={wineLotsActive}>
                  <Link href="/wine-lots">
                    <Grape className="h-4 w-4" />
                    <span>Lotes de Vino</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              {/* Movimientos */}
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={movementsActive}>
                  <Link href="/movements">
                    <ArrowLeftRight className="h-4 w-4" />
                    <span>Movimientos</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              {/* Botellas */}
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={bottlingActive}>
                  <Link href="/bottling">
                    <BottleWine className="h-4 w-4" />
                    <span>Botellas</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              {/* ✅ NUEVO: Analisis */}
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={analysisActive}>
                  <Link href="/analysis">
                    <FlaskConical className="h-4 w-4" />
                    <span>Analisis</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      {/* Footer con user button */}
      <SidebarFooter className="p-3">
        <BackofficeUserButton />
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  );
}
