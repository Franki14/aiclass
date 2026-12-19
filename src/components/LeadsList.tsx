"use client";

import Link from "next/link";
import { useState } from "react";
import { DeleteLeadDialog, LeadForm } from "@/components/LeadForm";
import { Button, card, inputClass, PageHeader, StageBadge, TempBadge, td, th } from "@/components/ui";
import { formatDate, isOverdue, money, total, VIEWS, type View } from "@/lib/sales";
import { useData } from "@/lib/store";
import { STAGES, type Lead } from "@/lib/types";

export function LeadsList({ initialView, initialOwner }: { initialView: View; initialOwner: string }) {
  const data = useData()!;
  const isManager = data.users.find((u) => u.id === data.sessionId)?.role === "Sales Manager";
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>(initialView);
  const [stage, setStage] = useState("all");
  const [owner, setOwner] = useState(initialOwner);
  const [editing, setEditing] = useState<Lead | "new" | null>(null);
  const [deleting, setDeleting] = useState<Lead | null>(null);

  const q = query.trim().toLowerCase();
  const leads = data.leads.filter(
    (l) =>
      VIEWS[view].test(l) &&
      (stage === "all" || l.stage === stage) &&
      (owner === "all" || l.ownerId === owner) &&
      (!q || `${l.company} ${l.id} ${l.contact} ${l.notes}`.toLowerCase().includes(q)),
  );
  const name = (id: string) => data.users.find((u) => u.id === id)?.name ?? "Unassigned";

  return (
    <>
      <PageHeader title="Leads" subtitle={`${leads.length} of ${data.leads.length} leads · ${money(total(leads))}`}>
        <Button onClick={() => setEditing("new")}>+ New lead</Button>
      </PageHeader>

      <div className="mb-4 grid gap-2 sm:grid-cols-4">
        <input type="search" aria-label="Search leads" placeholder="Search leads…" value={query} onChange={(e) => setQuery(e.target.value)} className={inputClass} />
        <select aria-label="View" value={view} onChange={(e) => setView(e.target.value as View)} className={inputClass}>
          {Object.entries(VIEWS).map(([key, v]) => (
            <option key={key} value={key}>
              {v.label}
            </option>
          ))}
        </select>
        <select aria-label="Stage" value={stage} onChange={(e) => setStage(e.target.value)} className={inputClass}>
          <option value="all">All stages</option>
          {STAGES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select aria-label="Salesperson" value={owner} onChange={(e) => setOwner(e.target.value)} className={inputClass}>
          <option value="all">All salespeople</option>
          {data.users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
      </div>

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[36rem] [&_td]:px-2.5 [&_th]:px-2.5">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className={th}>Customer</th>
              <th className={th}>Stage</th>
              <th className={th}>Value · Sales&shy;person</th>
              <th className={th}>Next follow-up</th>
              <th className={`${th} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {leads.map((l) => (
              <tr key={l.id} className="hover:bg-slate-50">
                <td className={td}>
                  <Link href={`/leads/${l.id}`} className="font-medium text-brand-700 hover:underline">
                    {l.company}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {[l.id.startsWith("LEAD-") && l.id, l.lastResult].filter(Boolean).join(" · ")}
                  </p>
                </td>
                <td className={td}>
                  <div className="flex flex-col items-start gap-1">
                    <StageBadge value={l.stage} />
                    <TempBadge value={l.temperature} />
                  </div>
                </td>
                <td className={`${td} whitespace-nowrap`}>
                  <p className="font-medium">{money(l.value)}</p>
                  <p className="text-xs text-slate-500">{name(l.ownerId)}</p>
                </td>
                <td className={`${td} ${isOverdue(l) ? "font-medium text-red-700" : ""}`}>{formatDate(l.nextFollowUp)}</td>
                <td className={`${td} text-right`}>
                  <button type="button" onClick={() => setEditing(l)} className="cursor-pointer text-brand-700 hover:underline">
                    Edit
                  </button>
                  {isManager && (
                    <button type="button" onClick={() => setDeleting(l)} className="ml-2.5 cursor-pointer text-red-600 hover:underline">
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {leads.length === 0 && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-sm text-slate-500">
                  No leads match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editing && <LeadForm lead={editing === "new" ? undefined : editing} users={data.users} currentUserId={data.sessionId!} onClose={() => setEditing(null)} />}
      {deleting && <DeleteLeadDialog lead={deleting} onClose={() => setDeleting(null)} />}
    </>
  );
}
