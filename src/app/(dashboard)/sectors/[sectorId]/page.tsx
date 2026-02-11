// ✅ src/app/sector/[sectorId]/page.tsx
import SectorIdView from "@/features/sectors/components/sector-id-view";

type PageProps = {
  params: { sectorId: string };
};

export default function SectorIdPage({ params }: PageProps) {
  return <SectorIdView sectorId={params.sectorId} />;
}
