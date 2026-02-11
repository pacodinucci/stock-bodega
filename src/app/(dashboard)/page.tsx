import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardHomePage() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Resumen</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Acá va el overview del sistema.
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Acciones rápidas</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Crear sector / cargar vino / movimientos, etc.
        </CardContent>
      </Card>
    </div>
  );
}
