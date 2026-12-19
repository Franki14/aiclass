import { BIG_DEAL, EXPIRY_WINDOW, isAtRisk, isExpiring, isHot, isOpen, isOverdue, isoDate, priority, QUIET_DAYS, reasons, todaysActions, total, URGENT_EXPIRY } from "./sales";
import type { Lead, User } from "./types";

/**
 * The only facts the AI is given. Figures are calculated here so the model never
 * has to add up or compare dates itself. Contact names, emails and phone numbers
 * are deliberately left out.
 */
export function buildContext(leads: Lead[], users: Pick<User, "id" | "name">[], askedBy: string) {
  const name = (id: string) => users.find((u) => u.id === id)?.name ?? "Unassigned";
  const figure = (list: Lead[]) => ({ count: list.length, valueRM: total(list) });
  const summary = (list: Lead[]) => ({
    activePipeline: figure(list.filter(isOpen)),
    hotLeads: figure(list.filter(isHot)),
    overdueFollowUps: figure(list.filter(isOverdue)),
    quotesExpiringSoon: figure(list.filter(isExpiring)),
    atRisk: figure(list.filter(isAtRisk)),
    // Ready-made lines: the model copies these, as it can slip when building long lists itself.
    atRiskListLargestFirst: list
      .filter(isAtRisk)
      .sort((a, b) => b.value - a.value)
      .map((l) => `${l.company}, RM ${l.value.toLocaleString("en-MY")}: ${reasons(l).map((r) => r.text).join("; ")}`),
    todaysActionsInOrder: todaysActions(list).map(
      ({ lead, level, why }, i) =>
        `${i + 1}. ${lead.company}, RM ${lead.value.toLocaleString("en-MY")} (${level}): ${why.map((r) => r.text).join("; ")}. Next: ${lead.nextAction || "set a next action"}`,
    ),
  });

  return JSON.stringify({
    today: isoDate(),
    askedBy,
    rules: {
      open: "stage is not Won or Lost",
      quotesExpiringSoon: `quote expires within ${EXPIRY_WINDOW} days`,
      atRisk: `follow-up overdue, quote expired or expiring within ${URGENT_EXPIRY} days, or no contact for ${QUIET_DAYS}+ days`,
      urgent: `quote expired or expiring within ${URGENT_EXPIRY} days, or Hot with overdue follow-up`,
      high: `other overdue follow-up, quote expiring within ${EXPIRY_WINDOW} days, no contact ${QUIET_DAYS}+ days, or due today and (Hot or RM ${BIG_DEAL}+)`,
      todayPriority: "any other follow-up due today",
      order: "todaysActionsInOrder is sorted by priority, then largest deal",
    },
    teamTotals: summary(leads),
    bySalesperson: Object.fromEntries(
      [...new Set(leads.map((l) => l.ownerId))].map((id) => [name(id), summary(leads.filter((l) => l.ownerId === id))]),
    ),
    leads: leads.map((l) => ({
      id: l.id,
      customer: l.company,
      salesperson: name(l.ownerId),
      valueRM: l.value,
      stage: l.stage,
      temperature: l.temperature,
      winProbabilityPct: l.probability,
      source: l.source,
      lastContact: l.lastContact,
      lastContactResult: l.lastResult,
      nextFollowUp: l.nextFollowUp || null,
      quoteExpiry: l.quoteExpiry || null,
      suggestedNextAction: l.nextAction,
      notes: l.notes,
      recentActivity: l.activities.slice(0, 3).map((a) => `${a.date} ${a.type}: ${a.text}`),
      priority: priority(l),
      atRisk: isAtRisk(l),
      attentionReasons: reasons(l).map((r) => r.text),
    })),
  });
}
