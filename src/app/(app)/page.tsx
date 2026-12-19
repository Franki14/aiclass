"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, card, inputClass, PageHeader, TempBadge, td, th } from "@/components/ui";
import { formatDate, isoDate, money, todaysActions, total, VIEWS, type View } from "@/lib/sales";
import { useData } from "@/lib/store";

const metrics: { view: View; label: string; hint: string; show: "value" | "count"; accent: string }[] = [
  { view: "open", label: "Active Pipeline", hint: "open deals", show: "value", accent: "border-t-brand-600" },
  { view: "hot", label: "Hot Leads", hint: "in value", show: "count", accent: "border-t-orange-500" },
  { view: "overdue", label: "Overdue Follow-ups", hint: "in value", show: "count", accent: "border-t-red-500" },
  { view: "expiring", label: "Quotes Expiring Soon", hint: "within 7 days", show: "count", accent: "border-t-amber-500" },
  { view: "risk", label: "At-Risk Revenue", hint: "deals need rescue", show: "value", accent: "border-t-red-700" },
];

export default function Overview() {
  const data = useData()!;
  const me = data.users.find((u) => u.id === data.sessionId)!;
  const [owner, setOwner] = useState(me.role === "Sales Executive" ? me.id : "all");
  const leads = data.leads.filter((l) => owner === "all" || l.ownerId === owner);
  const actions = todaysActions(leads);
  const name = (id: string) => data.users.find((u) => u.id === id)?.name ?? "Unassigned";

  return (
    <>
      <PageHeader title="Sales Overview" subtitle={`Figures as at ${formatDate(isoDate())}`}>
        <select aria-label="Salesperson" value={owner} onChange={(e) => setOwner(e.target.value)} className={`${inputClass} w-52`}>
          <option value="all">Whole team</option>
          {data.users
            .filter((u) => u.active)
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
        </select>
      </PageHeader>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {metrics.map((m) => {
          const list = leads.filter(VIEWS[m.view].test);
          const href = `/leads?view=${m.view}${owner === "all" ? "" : `&owner=${owner}`}`;
          return (
            <Link key={m.view} href={href} className={`${card} border-t-2 p-4 hover:border-slate-300 ${m.accent}`}>
              <p className="text-xs font-medium text-slate-500">{m.label}</p>
              <p className="mt-2 text-xl font-semibold whitespace-nowrap">{m.show === "value" ? money(total(list)) : list.length}</p>
              <p className="mt-1 text-xs text-slate-500">
                {m.view === "expiring" ? m.hint : m.show === "value" ? `${list.length} ${m.hint}` : `${money(total(list))} ${m.hint}`}
              </p>
            </Link>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-slate-500">
        At risk = follow-up overdue, quote expired or expiring within 3 days, or no contact for 10 days or more.
      </p>

      <section className={`${card} mt-6`}>
        <div className="flex items-baseline justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-semibold">Today&apos;s Actions</h2>
          <p className="text-sm text-slate-500">{actions.length} to do, most urgent first, then largest deal</p>
        </div>
        {actions.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">Nothing urgent today. Good work.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] [&_td]:px-2.5 [&_th]:px-2.5">
              <thead className="border-b border-slate-200 bg-slate-50">
                <tr>
                  <th className={th}>Customer</th>
                  <th className={th}>Value · Sales&shy;person</th>
                  <th className={th}>Why it needs attention</th>
                  <th className={th}>What to do next</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {actions.map(({ lead, level, why }) => (
                  <tr key={lead.id} className="hover:bg-slate-50">
                    <td className={`${td} max-w-56`}>
                      <Link href={`/leads/${lead.id}`} className="font-medium text-brand-700 hover:underline">
                        {lead.company}
                      </Link>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <TempBadge value={lead.temperature} />
                        {lead.id.startsWith("LEAD-") && lead.id}
                      </div>
                    </td>
                    <td className={`${td} whitespace-nowrap`}>
                      <p className="font-medium">{money(lead.value)}</p>
                      <p className="text-xs text-slate-500">{name(lead.ownerId)}</p>
                    </td>
                    <td className={td}>
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={level === "Urgent" ? "red" : level === "High" ? "amber" : "blue"}>{level} priority</Badge>
                        {why.map((r) => (
                          <Badge key={r.text} tone={r.tone}>
                            {r.text}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className={`${td} min-w-36 text-slate-700`}>{lead.nextAction || "Set a next action"}
                      {lead.notes && <p className="mt-1 text-xs text-slate-500">Note: {lead.notes}</p>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
