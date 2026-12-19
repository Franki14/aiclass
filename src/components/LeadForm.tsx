"use client";

import { useState } from "react";
import { isoDate } from "@/lib/sales";
import { createLead, deleteLead, updateLead } from "@/lib/store";
import { SOURCES, STAGES, TEMPERATURES, type Lead, type User } from "@/lib/types";
import { Button, Field, inputClass, Modal } from "./ui";

export function LeadForm({ lead, users, currentUserId, onClose }: { lead?: Lead; users: User[]; currentUserId: string; onClose: () => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const next = { ...f, value: Number(f.value), probability: Number(f.probability) } as unknown as Partial<Lead>;
    setBusy(true);
    const problem = lead ? await updateLead(lead.id, next) : await createLead({ ...next, lastContact: isoDate() });
    setBusy(false);
    if (problem) return setError(problem);
    onClose();
  }

  const text = (name: keyof Lead, label: string, props: React.ComponentProps<"input"> = {}) => (
    <Field label={label}>
      <input name={name} defaultValue={lead ? String(lead[name]) : ""} className={inputClass} {...props} />
    </Field>
  );
  const select = (name: keyof Lead, label: string, options: readonly string[], fallback: string) => (
    <Field label={label}>
      <select name={name} defaultValue={lead ? String(lead[name]) : fallback} className={inputClass}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </Field>
  );

  return (
    <Modal title={lead ? "Edit lead" : "New lead"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {text("company", "Company *", { required: true })}
        {text("contact", "Contact person")}
        {text("phone", "Phone")}
        {text("email", "Email", { type: "email" })}
        {text("value", "Deal value (RM) *", { type: "number", min: 0, step: 1, required: true })}
        <Field label="Salesperson">
          <select name="ownerId" defaultValue={lead?.ownerId ?? currentUserId} className={inputClass}>
            {users
              .filter((u) => u.active || u.id === lead?.ownerId)
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        </Field>
        {select("stage", "Stage", STAGES, "New")}
        {select("temperature", "Temperature", TEMPERATURES, "Warm")}
        {select("source", "Source", SOURCES, "Website")}
        {text("probability", "Win probability (%)", { type: "number", min: 0, max: 100 })}
        {text("lastResult", "Last contact result")}
        {text("nextFollowUp", "Next follow-up", { type: "date", defaultValue: lead ? lead.nextFollowUp : isoDate(1) })}
        {text("quoteExpiry", "Quote valid until", { type: "date" })}
        <Field label="Next action" className="sm:col-span-2">
          <input name="nextAction" defaultValue={lead?.nextAction} placeholder="e.g. Call to confirm budget" className={inputClass} />
        </Field>
        <Field label="Notes" className="sm:col-span-2">
          <textarea name="notes" defaultValue={lead?.notes} rows={3} className={inputClass} />
        </Field>
        {error && <p role="alert" className="text-sm text-red-700 sm:col-span-2">{error}</p>}
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>{lead ? "Save changes" : "Create lead"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function DeleteLeadDialog({ lead, onClose, onDeleted }: { lead: Lead; onClose: () => void; onDeleted?: () => void }) {
  const [error, setError] = useState("");

  return (
    <Modal title="Delete lead" onClose={onClose}>
      <p className="text-sm text-slate-600">
        Delete <strong>{lead.company}</strong> and its activity history? This cannot be undone.
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="danger"
          onClick={async () => {
            // Leave the lead's own page first, so it does not flash "not found".
            onDeleted?.();
            const problem = await deleteLead(lead.id);
            if (problem) return setError(problem);
            onClose();
          }}
        >
          Delete lead
        </Button>
      </div>
    </Modal>
  );
}
