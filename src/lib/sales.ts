import type { Lead } from "./types";

/**
 * The date the figures are calculated for. The sample CSV was written as of
 * 13 Nov 2026. Set to "" to use the real current date.
 */
export const DATA_DATE: string = "2026-11-13";

export const EXPIRY_WINDOW = 7; // "expiring soon"
export const URGENT_EXPIRY = 3; // quote expiry that makes a deal urgent / at risk
export const QUIET_DAYS = 10; // no contact for this long is a warning
export const BIG_DEAL = 30_000;

export function isoDate(offsetDays = 0) {
  const d = DATA_DATE ? new Date(DATA_DATE + "T00:00:00") : new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Whole days from today: negative is in the past. */
export function daysUntil(date: string) {
  return Math.round((Date.parse(date) - Date.parse(isoDate())) / 86_400_000);
}

export const money = (n: number) => "RM " + n.toLocaleString("en-MY");

export const formatDate = (date: string) =>
  date
    ? new Date(date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "—";

const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

export const isOpen = (l: Lead) => l.stage !== "Won" && l.stage !== "Lost";
export const isHot = (l: Lead) => isOpen(l) && l.temperature === "Hot";
export const isOverdue = (l: Lead) => isOpen(l) && !!l.nextFollowUp && daysUntil(l.nextFollowUp) < 0;
export const isExpiring = (l: Lead) => {
  if (!isOpen(l) || !l.quoteExpiry) return false;
  const d = daysUntil(l.quoteExpiry);
  return d >= 0 && d <= EXPIRY_WINDOW;
};
const isExpired = (l: Lead) => isOpen(l) && !!l.quoteExpiry && daysUntil(l.quoteExpiry) < 0;
const isQuiet = (l: Lead) => isOpen(l) && !!l.lastContact && daysUntil(l.lastContact) <= -QUIET_DAYS;
const isClosingWindow = (l: Lead) => isExpiring(l) && daysUntil(l.quoteExpiry) <= URGENT_EXPIRY;
export const isAtRisk = (l: Lead) => isOverdue(l) || isExpired(l) || isClosingWindow(l) || isQuiet(l);

export type Priority = "Urgent" | "High" | "Today";
const RANK: Record<Priority, number> = { Urgent: 0, High: 1, Today: 2 };

/** null means the lead does not need action today. */
export function priority(l: Lead): Priority | null {
  if (!isOpen(l)) return null;
  const dueToday = !!l.nextFollowUp && daysUntil(l.nextFollowUp) === 0;
  const hot = l.temperature === "Hot";
  if (isExpired(l) || isClosingWindow(l) || (hot && isOverdue(l))) return "Urgent";
  if (isOverdue(l) || isExpiring(l) || isQuiet(l) || (dueToday && (hot || l.value >= BIG_DEAL))) return "High";
  return dueToday ? "Today" : null;
}

export type Reason = { text: string; tone: "red" | "amber" | "blue"; score: number };

/** Why a lead needs attention today, most urgent first. */
export function reasons(l: Lead): Reason[] {
  if (!isOpen(l)) return [];
  const list: Reason[] = [];
  if (isExpired(l))
    list.push({ text: `Quote expired ${plural(-daysUntil(l.quoteExpiry))} ago`, tone: "red", score: 90 });
  if (isExpiring(l)) {
    const d = daysUntil(l.quoteExpiry);
    list.push({
      text: d === 0 ? "Quote expires today" : `Quote expires in ${plural(d)}`,
      tone: d <= 2 ? "red" : "amber",
      score: 85 - d,
    });
  }
  if (isOverdue(l)) {
    const d = -daysUntil(l.nextFollowUp);
    list.push({ text: `Follow-up overdue by ${plural(d)}`, tone: "red", score: 70 + Math.min(d, 10) });
  } else if (l.nextFollowUp && daysUntil(l.nextFollowUp) === 0) {
    list.push({ text: "Follow-up due today", tone: "blue", score: 50 });
  }
  if (isQuiet(l))
    list.push({ text: `No contact for ${plural(-daysUntil(l.lastContact))}`, tone: "amber", score: 40 });
  return list.sort((a, b) => b.score - a.score);
}

/** Leads to work on today: by priority, then largest deal first. */
export function todaysActions(leads: Lead[]) {
  return leads
    .flatMap((lead) => {
      const level = priority(lead);
      return level ? [{ lead, level, why: reasons(lead) }] : [];
    })
    .sort((a, b) => RANK[a.level] - RANK[b.level] || b.lead.value - a.lead.value);
}

export const VIEWS = {
  all: { label: "All leads", test: () => true },
  open: { label: "Active pipeline", test: isOpen },
  hot: { label: "Hot leads", test: isHot },
  overdue: { label: "Overdue follow-ups", test: isOverdue },
  expiring: { label: "Quotes expiring soon", test: isExpiring },
  risk: { label: "At risk", test: isAtRisk },
} satisfies Record<string, { label: string; test: (l: Lead) => boolean }>;

export type View = keyof typeof VIEWS;

export const total = (leads: Lead[]) => leads.reduce((sum, l) => sum + l.value, 0);
