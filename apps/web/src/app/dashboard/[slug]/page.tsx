import type { Metadata } from "next";
import { STRINGS } from "@/lib/strings";
import { Dashboard } from "./dashboard";

export const metadata: Metadata = {
  title: STRINGS.dashboard.title,
  robots: { index: false },
};

/** "/dashboard/[slug]": the seller's private dashboard. */
export default async function DashboardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <Dashboard slug={slug} />;
}
