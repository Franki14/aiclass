import { LeadsList } from "@/components/LeadsList";
import { VIEWS, type View } from "@/lib/sales";

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const { view, owner } = await searchParams;
  const initialView = typeof view === "string" && Object.hasOwn(VIEWS, view) ? (view as View) : "all";
  const initialOwner = typeof owner === "string" ? owner : "all";
  return <LeadsList key={`${initialView}:${initialOwner}`} initialView={initialView} initialOwner={initialOwner} />;
}
