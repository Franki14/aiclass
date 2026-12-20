"use client";

import { FunctionsHttpError, type SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { connect, loadData, toLeadRow } from "./db";
import type { Activity, Data, Lead, LogEntry, Role, TelegramAccount } from "./types";

// The data lives in Supabase. This keeps a copy in memory for the screens to read.
let client: SupabaseClient | null = null;
let cache: Data | null = null;
let started = false;
const listeners = new Set<() => void>();
const SIGNED_OUT: Data = { users: [], leads: [], sessionId: null };

const db = () => (client ??= connect());

function publish(next: Data) {
  cache = next;
  listeners.forEach((l) => l());
}

export async function reload() {
  try {
    const { data } = await db().auth.getSession();
    if (!data.session) return publish(SIGNED_OUT);
    const loaded = await loadData(db());
    const me = loaded.users.find((u) => u.authId === data.session.user.id && u.active);
    if (!me) {
      // A login that is not an active team member gets nothing.
      await db().auth.signOut();
      return publish(SIGNED_OUT);
    }
    publish({ ...loaded, sessionId: me.id });
  } catch (error) {
    console.error(error);
    publish({ ...(cache ?? SIGNED_OUT), error: error instanceof Error ? error.message : "Could not reach the database." });
  }
}

function start() {
  if (started) return;
  started = true;
  db().auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") publish(SIGNED_OUT);
  });
  // Pick up colleagues' changes when coming back to the window.
  window.addEventListener("focus", () => cache?.sessionId && reload());
  reload();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  start();
  return () => {
    listeners.delete(listener);
  };
}

/** null while loading. sessionId is null when signed out. */
export const useData = () => useSyncExternalStore(subscribe, () => cache, () => null);

/** Returns an error message, or null when signed in. */
export async function signIn(email: string, password: string) {
  const { error } = await db().auth.signInWithPassword({ email, password });
  if (error) return error.message === "Invalid login credentials" ? "Wrong email or password." : error.message;
  await reload();
  if (cache?.error) return cache.error;
  return cache?.sessionId ? null : "This account has no access. Ask your Sales Manager.";
}

export const signOut = () => db().auth.signOut();

export const accessToken = async () => (await db().auth.getSession()).data.session?.access_token;

// Each change returns an error message, or null when it was saved.
async function saved(request: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await request;
  if (error) return `Not saved: ${error.message}`;
  await reload();
  return null;
}

export const createLead = (lead: Partial<Lead>) => saved(db().from("leads").insert(toLeadRow(lead)));
export const updateLead = (id: string, lead: Partial<Lead>) => saved(db().from("leads").update(toLeadRow(lead)).eq("id", id));
export async function deleteLead(id: string) {
  // The database skips rows you may not delete without raising an error, so check one was removed.
  const { data, error } = await db().from("leads").delete().eq("id", id).select("id");
  if (error) return `Not deleted: ${error.message}`;
  await reload();
  return data.length ? null : "Not deleted. Only a Sales Manager can delete leads.";
}
export const addActivity = (leadId: string, a: Omit<Activity, "id">) =>
  saved(db().from("activities").insert({ lead_id: leadId, date: a.date, type: a.type, text: a.text, by_name: a.by }));

export type UserChange =
  | { action: "save"; id?: string; name: string; email: string; phone: string; role: Role; active: boolean; password: string }
  | { action: "delete"; id: string; heirId: string };

/** Users and logins are changed on the server, which checks that you are a Sales Manager. */
export async function manageUser(change: UserChange) {
  const { error } = await db().functions.invoke("manage-users", { body: change });
  if (error) {
    const detail = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
    return (detail?.error as string) ?? `Not saved: ${error.message}`;
  }
  await reload();
  return null;
}

// Team Activity page. The database only answers these for a Sales Manager.
export async function loadTelegram(): Promise<{ accounts: TelegramAccount[]; log: LogEntry[]; error?: string }> {
  const [chats, log] = await Promise.all([
    db().from("telegram_chats").select("chat_id, member_id, tg_name, tg_username, seen_at").order("seen_at", { ascending: false }),
    db().from("telegram_log").select("*").order("at", { ascending: false }).limit(100),
  ]);
  const error = chats.error?.message ?? log.error?.message;
  return {
    accounts: (chats.data ?? []).map((c) => ({ chatId: c.chat_id, memberId: c.member_id, name: c.tg_name, username: c.tg_username, seenAt: c.seen_at })),
    log: (log.data ?? []).map((e) => ({ id: e.id, at: e.at, by: e.by_name, leadId: e.lead_id, company: e.company, changes: e.changes })),
    error,
  };
}

/** Gives a salesperson this Telegram account, or removes theirs when chatId is null. */
export async function linkTelegram(memberId: string, chatId: number | null) {
  // One account per salesperson: whichever they had before is removed.
  let remove = db().from("telegram_chats").delete().eq("member_id", memberId);
  if (chatId !== null) remove = remove.neq("chat_id", chatId);
  const { error } = await remove;
  if (error) return `Not saved: ${error.message}`;
  if (chatId === null) return null;
  const { error: linkError } = await db().from("telegram_chats").update({ member_id: memberId, code_ok: true, history: [] }).eq("chat_id", chatId);
  return linkError ? `Not saved: ${linkError.message}` : null;
}
