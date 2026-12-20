import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Activity, Lead, User } from "./types";

/** Every query runs as the signed-in person, so the database's access rules apply. */
export function connect(accessToken?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase settings are missing from .env.local.");
  return createClient(
    url,
    key,
    accessToken ? { global: { headers: { Authorization: `Bearer ${accessToken}` } }, auth: { persistSession: false } } : undefined,
  );
}

type Row = Record<string, unknown>;

const toUser = (r: Row) =>
  ({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    role: r.role,
    active: r.active,
    hasLogin: !!r.auth_user_id,
    authId: r.auth_user_id,
  }) as User;

const toLead = (r: Row) =>
  ({
    id: r.id,
    company: r.company,
    contact: r.contact,
    email: r.email,
    phone: r.phone,
    value: Number(r.value),
    stage: r.stage,
    temperature: r.temperature,
    source: r.source,
    probability: r.probability,
    lastResult: r.last_result,
    ownerId: r.owner_id,
    lastContact: r.last_contact ?? "",
    nextFollowUp: r.next_follow_up ?? "",
    nextAction: r.next_action,
    quoteExpiry: r.quote_expiry ?? "",
    notes: r.notes,
    activities: ((r.activities ?? []) as Row[]).map(
      (a) => ({ id: a.id, date: a.date, type: a.type, text: a.text, by: a.by_name, at: a.created_at }) as Activity,
    ),
  }) as Lead;

const COLUMNS = {
  company: "company",
  contact: "contact",
  email: "email",
  phone: "phone",
  value: "value",
  stage: "stage",
  temperature: "temperature",
  source: "source",
  probability: "probability",
  lastResult: "last_result",
  ownerId: "owner_id",
  lastContact: "last_contact",
  nextFollowUp: "next_follow_up",
  nextAction: "next_action",
  quoteExpiry: "quote_expiry",
  notes: "notes",
} as const;

const DATES: string[] = ["lastContact", "nextFollowUp", "quoteExpiry"];

/** Only the fields given are written. An empty date is stored as no date. */
export function toLeadRow(lead: Partial<Lead>) {
  return Object.fromEntries(
    Object.entries(COLUMNS)
      .filter(([field]) => field in lead)
      .map(([field, column]) => {
        const value = lead[field as keyof Lead];
        return [column, DATES.includes(field) && !value ? null : value];
      }),
  );
}

export async function loadData(db: SupabaseClient) {
  const [team, leads] = await Promise.all([
    db.from("team_members").select("*").order("created_at").order("name"),
    db
      .from("leads")
      .select("*, activities(*)")
      .order("created_at", { ascending: false })
      .order("id")
      .order("date", { referencedTable: "activities", ascending: false })
      .order("created_at", { referencedTable: "activities", ascending: false }),
  ]);
  const error = team.error ?? leads.error;
  if (error) throw new Error(error.message);
  return { users: team.data!.map(toUser), leads: leads.data!.map(toLead) };
}
