// src/features/wine-lots/components/create-wine-lot-dialog.tsx

"use client";

import * as React from "react";
import { ResponsiveDialog } from "@/components/responsive-dialog";
import { CreateWineLotForm } from "./create-wine-lot-form";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCreated?: () => void;
};

export function CreateWineLotDialog({ open, onOpenChange, onCreated }: Props) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Nuevo Lote de Vino"
      description="Creación de un lote de vino"
    >
      <CreateWineLotForm
        onCreated={() => {
          onOpenChange(false);
          onCreated?.();
        }}
        onCancel={() => onOpenChange(false)}
      />
    </ResponsiveDialog>
  );
}
