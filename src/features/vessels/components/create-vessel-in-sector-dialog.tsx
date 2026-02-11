"use client";

import * as React from "react";
import { ResponsiveDialog } from "@/components/responsive-dialog";
import CreateVesselForm from "./create-vessel-form";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  sectorId: string;
  onCreated?: () => void; // refetch afuera
};

export function CreateVesselInSectorDialog({
  open,
  onOpenChange,
  sectorId,
  onCreated,
}: Props) {
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Nuevo espacio"
      description="Se creará dentro de este sector"
    >
      <CreateVesselForm
        sectorId={sectorId}
        onCancel={() => onOpenChange(false)}
        onSuccess={() => {
          onOpenChange(false);
          onCreated?.();
        }}
      />
    </ResponsiveDialog>
  );
}
