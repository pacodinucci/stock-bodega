"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

import { useRouteLabelsStore } from "@/store/route-labels-store";

function isIdLike(seg: string) {
  // Prisma CUID suele empezar con "c" y es alfanumérico largo.
  // No importa perfecto; solo para heurística.
  return seg.length > 10;
}

export function AppBreadcrumb() {
  const pathname = usePathname();
  const labels = useRouteLabelsStore((s) => s.labels); // ✅ reactivo

  const segments = React.useMemo(() => {
    const clean = (pathname ?? "/").split("?")[0].split("#")[0];
    return clean.split("/").filter(Boolean);
  }, [pathname]);

  // Armamos crumbs con href incremental
  const crumbs = React.useMemo(() => {
    const out: { href: string; label: string; isLast: boolean }[] = [];

    // si tu layout vive bajo /dashboard, ajustá acá:
    // ej: ignorar "dashboard" en breadcrumb si no querés mostrarlo
    const visibleSegments =
      segments[0] === "dashboard" ? segments.slice(1) : segments;

    let acc = "";
    for (let i = 0; i < visibleSegments.length; i++) {
      const seg = visibleSegments[i];
      acc += `/${seg}`;
      const isLast = i === visibleSegments.length - 1;

      // defaults
      let label = seg;

      // ✅ Labels amigables para rutas conocidas
      if (seg === "sectors") label = "Sectores";
      if (seg === "vessels") label = "Espacios";

      // ✅ Caso clave: /sectors/:sectorId => mostrar nombre del sector
      const prev = visibleSegments[i - 1];
      if (prev === "sectors" && isIdLike(seg)) {
        label = labels?.[`sector:${seg}`] ?? "Detalle";
      }

      out.push({ href: acc, label, isLast });
    }

    return out;
  }, [segments, labels]);

  if (crumbs.length === 0) return null;

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {crumbs.map((c, idx) => (
          <React.Fragment key={c.href}>
            <BreadcrumbItem>
              {c.isLast ? (
                <BreadcrumbPage>{c.label}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink asChild>
                  <Link href={c.href}>{c.label}</Link>
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>

            {!c.isLast && <BreadcrumbSeparator />}
          </React.Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
