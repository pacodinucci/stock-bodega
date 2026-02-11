"use client";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { AppBreadcrumb } from "@/components/app-breadcrumb";
import { ModeToggle } from "./mode-toggle";

export function DashboardHeader() {
  return (
    <header className="flex h-14 items-center gap-4 border-b px-4">
      <SidebarTrigger />

      <AppBreadcrumb />

      <div className="flex-1" />

      <ModeToggle />
    </header>
  );
}
