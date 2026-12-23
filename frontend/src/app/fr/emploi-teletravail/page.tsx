import { LandingPage, landingMetadata } from "@/components/landing-page";
import { LANDINGS } from "@/lib/landing";

const landing = LANDINGS.find((l) => l.path === "/fr/emploi-teletravail")!;

export const metadata = landingMetadata(landing);

export default function EmploiTeletravailPage() {
  return <LandingPage landing={landing} />;
}
