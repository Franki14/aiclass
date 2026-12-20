// What the Telegram bot says and does. Server only: it uses the Supabase secret key.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { askGemini, type Message } from "./ai";
import { buildContext } from "./ai-context";
import { loadData, toLeadRow } from "./db";
import { formatDate, isoDate, money, reasons, todaysActions } from "./sales";
import type { Lead, User } from "./types";

const NOT_FOUND = "Lead not found, please check the name";

const HELP = `You can send:
- today : your actions for today
- done NovaTech, next follow-up 20 Nov
  (add a short note if you like: done NovaTech, sent proposal, next follow-up 20 Nov)
- any question about your leads
- /logout : unlink this phone`;

type Chat = { chat_id: number; member_id: string | null; code_ok: boolean; wrong_codes: number; wrong_codes_on: string | null; history: Message[] };

export function adminDb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
}

function check<T>({ data, error }: { data: T; error: { message: string } | null }) {
  if (error) throw new Error(error.message);
  return data;
}

/** Returns the reply, or null when this update was already handled. */
export async function reply(db: SupabaseClient, chatId: number, updateId: number, text: string, from: { name: string; username: string }): Promise<string | null> {
  check(await db.from("telegram_chats").upsert({ chat_id: chatId }, { onConflict: "chat_id", ignoreDuplicates: true }));
  // Telegram sends an update again if it did not get an answer: do not run it twice.
  const chat = check(
    await db.from("telegram_chats").update({ last_update_id: updateId, tg_name: from.name, tg_username: from.username, seen_at: new Date().toISOString() }).eq("chat_id", chatId).neq("last_update_id", updateId).select("*"),
  )?.[0] as Chat | undefined;
  if (!chat) return null;

  const save = async (patch: Partial<Chat>) => check(await db.from("telegram_chats").update(patch).eq("chat_id", chatId));

  // 1. The team code keeps strangers who find the bot away from customer data.
  if (!chat.code_ok) {
    const code = process.env.TELEGRAM_TEAM_CODE!.trim().toUpperCase();
    const today = new Date().toISOString().slice(0, 10);
    const wrong = chat.wrong_codes_on === today ? chat.wrong_codes : 0;
    if (wrong >= 5) return "Too many wrong codes. Try again tomorrow.";
    // "/start CODE" is what a t.me/<bot>?start=CODE link sends.
    const typed = text.replace(/^\/start\s*/i, "").trim().toUpperCase();
    if (typed !== code) {
      if (typed) await save({ wrong_codes: wrong + 1, wrong_codes_on: today });
      return typed ? "That code is not right." : "Hi! Please send the team code, or ask your Sales Manager to link you.";
    }
    await save({ code_ok: true });
    text = "/start";
  }

  const data = await loadData(db);
  const me = data.users.find((u) => u.id === chat.member_id && u.active);

  // 2. Ask which salesperson this is, once.
  if (!me) {
    const people = data.users.filter((u) => u.active && u.role === "Sales Executive").sort((a, b) => a.name.localeCompare(b.name));
    const answer = text.trim().toLowerCase();
    const picked = /^\d+$/.test(answer) ? people[Number(answer) - 1] : people.find((u) => u.name.toLowerCase() === answer);
    const list = `Which salesperson are you? Reply with the number.\n${people.map((u, i) => `${i + 1}. ${u.name}`).join("\n")}`;
    if (!picked) return list;
    const { error } = await db.from("telegram_chats").update({ member_id: picked.id }).eq("chat_id", chatId);
    if (error?.code === "23505") return `${picked.name} is already linked to another phone. Ask your Sales Manager.`;
    if (error) throw new Error(error.message);
    return `Thanks ${picked.name}, I will remember you.\n\n${HELP}`;
  }

  const command = text.trim();
  if (/^\/logout\b/i.test(command)) {
    check(await db.from("telegram_chats").delete().eq("chat_id", chatId));
    return "Unlinked. Send the team code to link again.";
  }
  if (/^\/(start|help)\b|^help$/i.test(command)) return `Hi ${me.name}.\n\n${HELP}`;

  const mine = data.leads.filter((l) => l.ownerId === me.id);
  if (/^\/?today[.!?]?$/i.test(command)) return todayList(mine);

  const done = command.match(/^\/?done\b[\s:,-]*([\s\S]*)$/i);
  if (done) return markDone(db, me, mine, done[1]);

  // 3. Anything else is a question, answered the same way as Ask Sales AI.
  if (!check(await db.rpc("take_bot_turn", { chat: chatId }))) return "Too many questions. Wait a while and try again.";
  const question: Message = { role: "user", text: command.slice(0, 1000) };
  const result = await askGemini(buildContext(data.leads, data.users, me.name), [...chat.history, question]);
  if (!("answer" in result)) return "Sales AI is not available just now. Please try again.";
  await save({ history: [...chat.history, question, { role: "model" as const, text: result.answer.slice(0, 4000) }].slice(-6) });
  return result.answer;
}

function todayList(leads: Lead[]) {
  const actions = todaysActions(leads);
  if (!actions.length) return "Nothing due today. Well done!";
  const lines = actions.map(
    ({ lead, level, why }, i) =>
      `${i + 1}. ${lead.company} - ${money(lead.value)} (${level})\nWhy: ${why.map((r) => r.text).join("; ")}\nDo: ${lead.nextAction || "Set a next action"}`,
  );
  return [`Today, ${formatDate(isoDate())}: ${actions.length} to do`, ...lines].join("\n\n");
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Reads a date at the start of the text: 20 Nov, 20/11, 2026-11-20, today or tomorrow. */
function readDate(text: string): { date: string; rest: string } | null {
  const word = text.match(/^(today|tomorrow)\b/i);
  if (word) return { date: isoDate(word[1].toLowerCase() === "today" ? 0 : 1), rest: text.slice(word[0].length) };

  let day: number, month: number, year: number | undefined;
  let m: RegExpMatchArray | null;
  if ((m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})\b/))) [year, month, day] = [+m[1], +m[2], +m[3]];
  else if ((m = text.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/))) [day, month, year] = [+m[1], +m[2], m[3] ? +m[3] : undefined];
  else if ((m = text.match(/^(\d{1,2})(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(\d{4}))?\b/i)))
    [day, month, year] = [+m[1], MONTHS.indexOf(m[2].toLowerCase()) + 1, m[3] ? +m[3] : undefined];
  else return null;

  const build = (y: number) => `${y}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const today = isoDate();
  let date = build(year ?? +today.slice(0, 4));
  // Without a year, a date long past means next year. A recent one is probably a typing slip.
  if (!year && Date.parse(today) - Date.parse(date) > 180 * 86_400_000) date = build(+today.slice(0, 4) + 1);
  const valid = new Date(date + "T00:00:00Z");
  if (Number.isNaN(valid.getTime()) || valid.toISOString().slice(0, 10) !== date) return null;
  return { date, rest: text.slice(m[0].length) };
}

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const trim = (s: string) => s.replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "");

async function markDone(db: SupabaseClient, me: User, leads: Lead[], input: string) {
  const format = "Please send it like this:\ndone NovaTech, next follow-up 20 Nov";
  const marker = input.match(/next\s*follow[\s-]*up(?:\s*(?:on|date|is))?[\s:]*/i);
  if (!marker) return format;
  const next = readDate(input.slice(marker.index! + marker[0].length));
  if (!next) return format;
  if (next.date < isoDate()) return `${formatDate(next.date)} is in the past. Please give a later date.`;

  const [name, ...notes] = input.slice(0, marker.index).split(",");
  const wanted = plain(name);
  if (wanted.length < 3) return NOT_FOUND;
  const exact = leads.filter((l) => plain(l.company) === wanted || plain(l.id) === wanted);
  const found = exact.length ? exact : leads.filter((l) => plain(l.company).includes(wanted));
  if (!found.length) return NOT_FOUND;
  if (found.length > 1) return `More than one match: ${found.map((l) => l.company).join(", ")}. Please type the full name.`;

  const lead = found[0];
  const note = trim([trim(notes.join(",")), trim(next.rest)].filter(Boolean).join(". ")).slice(0, 500);
  const today = isoDate();
  const line = `${formatDate(today)} (${me.name}, Telegram): ${note || "Followed up"}. Next follow-up ${formatDate(next.date)}.`;
  const changes: Partial<Lead> = {
    lastContact: today,
    nextFollowUp: next.date,
    notes: [lead.notes, line].filter(Boolean).join("\n").slice(-5000),
    ...(note && { lastResult: note }),
  };
  check(await db.from("leads").update(toLeadRow(changes)).eq("id", lead.id));
  check(
    await db.from("activities").insert({ lead_id: lead.id, date: today, type: "Follow-up", text: note || "Followed up", by_name: me.name }),
  );

  // For the manager's Team Activity page.
  const shown = (d: string) => (d ? formatDate(d) : "none");
  const changed = [
    { field: "Last follow-up", from: shown(lead.lastContact), to: shown(today) },
    { field: "Next follow-up", from: shown(lead.nextFollowUp), to: shown(next.date) },
    { field: "Note", from: "", to: note || "Followed up" },
  ];
  const { error: logError } = await db
    .from("telegram_log")
    .insert({ member_id: me.id, by_name: me.name, lead_id: lead.id, company: lead.company, changes: changed });
  // The lead is already saved, so a log problem must not look like a failed update.
  if (logError) console.error("Could not write the Telegram log", logError.message);

  const still = reasons({ ...lead, ...changes }).map((r) => r.text);
  return [
    `Updated: ${lead.company}`,
    `Last follow-up: ${formatDate(today)}`,
    `Next follow-up: ${formatDate(next.date)}`,
    ...(still.length ? [`Still to watch: ${still.join("; ")}`] : []),
  ].join("\n");
}
