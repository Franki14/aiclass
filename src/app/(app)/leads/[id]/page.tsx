"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { DeleteLeadDialog, LeadForm } from "@/components/LeadForm";
import { Badge, Button, card, Field, inputClass, StageBadge, TempBadge } from "@/components/ui";
import { formatDate, isoDate, money, reasons } from "@/lib/sales";
import { addActivity, updateLead, useData } from "@/lib/store";
import { STAGES, type Activity, type Lead } from "@/lib/types";

export default function LeadDetails() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const data = useData()!;
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lead = data.leads.find((l) => l.id === id);
  const me = data.users.find((u) => u.id === data.sessionId)!;

  if (leaving) return null;
  if (!lead)
    return (
      <p className="text-sm text-slate-600">
        This lead no longer exists. <Link href="/leads" className="text-brand-700 underline">Back to leads</Link>
      </p>
    );

  const owner = data.users.find((u) => u.id === lead.ownerId)?.name ?? "Unassigned";
  const why = reasons(lead);

  async function change(patch: Partial<Lead>) {
    setError((await updateLead(id, patch)) ?? "");
  }

  async function logActivity(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const type = f.type as Activity["type"];
    setBusy(true);
    let problem = await addActivity(id, { date: isoDate(), type, text: f.text, by: me.name });
    problem ??= await updateLead(id, {
      // An internal note is not contact with the customer.
      ...(type === "Note" ? {} : { lastContact: isoDate(), lastResult: f.text }),
      nextFollowUp: f.nextFollowUp,
      nextAction: f.nextAction,
    });
    setBusy(false);
    setError(problem ?? "");
    if (!problem) form.reset();
  }

  const details: [string, React.ReactNode][] = [
    ["Lead ID", lead.id],
    ["Contact", lead.contact || "—"],
    ["Phone", lead.phone ? <a href={`tel:${lead.phone}`} className="text-brand-700 hover:underline">{lead.phone}</a> : "—"],
    ["Email", lead.email ? <a href={`mailto:${lead.email}`} className="break-all text-brand-700 hover:underline">{lead.email}</a> : "—"],
    ["Source", lead.source],
    ["Salesperson", owner],
    ["Win probability", `${lead.probability}%`],
    ["Last contact result", lead.lastResult || "—"],
    ["Last contact", formatDate(lead.lastContact)],
    ["Next follow-up", formatDate(lead.nextFollowUp)],
    ["Quote valid until", formatDate(lead.quoteExpiry)],
  ];

  return (
    <>
      <Link href="/leads" className="text-sm text-slate-500 hover:text-slate-800">
        ← Back to leads
      </Link>
      <div className="mt-2 mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{lead.company}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-lg font-semibold">{money(lead.value)}</span>
            <StageBadge value={lead.stage} />
            <TempBadge value={lead.temperature} />
            {why.map((r) => (
              <Badge key={r.text} tone={r.tone}>
                {r.text}
              </Badge>
            ))}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
          {me.role === "Sales Manager" && (
            <Button variant="secondary" className="!text-red-600" onClick={() => setDeleting(true)}>
              Delete
            </Button>
          )}
        </div>
      </div>

      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}

      <ol className={`${card} mb-5 flex overflow-x-auto p-1`} aria-label="Stage">
        {STAGES.map((s) => (
          <li key={s} className="flex-1">
            <button
              type="button"
              aria-current={s === lead.stage ? "step" : undefined}
              onClick={() => change({ stage: s })}
              className={`w-full cursor-pointer rounded-md px-3 py-2 text-xs font-medium whitespace-nowrap ${s === lead.stage ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {s}
            </button>
          </li>
        ))}
      </ol>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5">
          <section className={`${card} p-4`}>
            <h2 className="mb-3 text-base font-semibold">Details</h2>
            <dl className="space-y-3 text-sm">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-0.5">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className={`${card} p-4`}>
            <h2 className="mb-2 text-base font-semibold">Notes</h2>
            <p className="text-sm whitespace-pre-wrap text-slate-700">{lead.notes || "No notes yet."}</p>
          </section>
        </div>

        <div className="space-y-5 lg:col-span-2">
          <section className="rounded-lg border border-brand-600/30 bg-brand-50 p-4">
            <h2 className="text-xs font-semibold tracking-wide text-brand-700 uppercase">Next action</h2>
            <p className="mt-1 text-sm">{lead.nextAction || "No next action set."}</p>
          </section>

          <section className={`${card} p-4`}>
            <h2 className="mb-3 text-base font-semibold">Log an activity</h2>
            <form onSubmit={logActivity} key={`${lead.nextAction}|${lead.nextFollowUp}`} className="grid gap-3 sm:grid-cols-2">
              <Field label="Type">
                <select name="type" className={inputClass}>
                  {["Call", "Follow-up", "WhatsApp", "Email", "Meeting", "Note"].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </Field>
              <Field label="Next follow-up">
                <input type="date" name="nextFollowUp" defaultValue={isoDate(3)} min={isoDate()} className={inputClass} />
              </Field>
              <Field label="What happened? *" className="sm:col-span-2">
                <textarea name="text" required rows={2} className={inputClass} />
              </Field>
              <Field label="Next action" className="sm:col-span-2">
                <input name="nextAction" defaultValue={lead.nextAction} className={inputClass} />
              </Field>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={busy}>Save activity</Button>
              </div>
            </form>
          </section>

          <section className={`${card} p-4`}>
            <h2 className="mb-3 text-base font-semibold">Activity history</h2>
            {lead.activities.length === 0 && <p className="text-sm text-slate-500">No activity yet.</p>}
            <ul className="divide-y divide-slate-100">
              {lead.activities.map((a) => (
                <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <Badge tone="blue">{a.type}</Badge>
                    {formatDate(a.date)} · {a.by}
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{a.text}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>

      {editing && <LeadForm lead={lead} users={data.users} currentUserId={me.id} onClose={() => setEditing(false)} />}
      {deleting && (
        <DeleteLeadDialog
          lead={lead}
          onClose={() => setDeleting(false)}
          onDeleted={() => {
            setLeaving(true);
            router.replace("/leads");
          }}
        />
      )}
    </>
  );
}
