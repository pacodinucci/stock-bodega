import * as React from "react";
import { Button } from "@/components/ui/button";

type ViewHeaderProps = {
  title: string;
  description?: React.ReactNode;

  /** Texto del botón (ej: "Nuevo sector") */
  actionLabel?: string;

  /** Ícono opcional a la izquierda del label */
  actionIcon?: React.ReactNode;

  /** Click handler (si no lo pasás, podés usar actionHref) */
  onAction?: () => void;

  /** Si querés que el botón sea un Link (pasás el href) */
  actionHref?: string;

  /** Deshabilitar botón (por ejemplo cuando está guardando) */
  actionDisabled?: boolean;

  /** Ocultar el botón por completo */
  hideAction?: boolean;

  /** Render personalizado del action area (si querés algo más complejo) */
  actionSlot?: React.ReactNode;

  /** Permite cambiar el variant del botón */
  actionVariant?: React.ComponentProps<typeof Button>["variant"];
};

export function ViewHeader({
  title,
  description,
  actionLabel = "Nuevo",
  actionIcon,
  onAction,
  actionHref,
  actionDisabled,
  hideAction,
  actionSlot,
  actionVariant = "default",
}: ViewHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold">{title}</h1>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>

      {!hideAction && (
        <div className="shrink-0">
          {actionSlot ? (
            actionSlot
          ) : actionHref ? (
            <Button asChild variant={actionVariant} disabled={actionDisabled}>
              <a href={actionHref}>
                {actionIcon ? <span className="mr-2">{actionIcon}</span> : null}
                {actionLabel}
              </a>
            </Button>
          ) : (
            <Button
              type="button"
              variant={actionVariant}
              onClick={onAction}
              disabled={actionDisabled}
            >
              {actionIcon ? <span className="mr-2">{actionIcon}</span> : null}
              {actionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
