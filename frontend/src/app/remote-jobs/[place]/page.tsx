import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LandingPage, landingMetadata } from "@/components/landing-page";
import { REMOTE_JOBS } from "@/lib/landing";

export function generateStaticParams() {
  return [...REMOTE_JOBS.keys()].map((place) => ({ place }));
}

export async function generateMetadata({ params }: PageProps<"/remote-jobs/[place]">): Promise<Metadata> {
  const landing = REMOTE_JOBS.get((await params).place);
  return landing ? landingMetadata(landing) : {};
}

export default async function RemoteJobsPage({ params }: PageProps<"/remote-jobs/[place]">) {
  const landing = REMOTE_JOBS.get((await params).place);
  if (!landing) notFound();
  return <LandingPage landing={landing} />;
}
