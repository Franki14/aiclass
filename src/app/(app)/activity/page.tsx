"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { card, inputClass, PageHeader, td, th } from "@/components/ui";
import { formatDate, isoDate, isOpen, isOverdue, money, total } from "@/lib/sales";
import { linkTelegram, loadTelegram, reload, useData } from "@/lib/store";
import type { TelegramAccount } from "@/lib/types";

// Times are shown in Malaysia time, whatever the computer is set to.
const zone = "Asia/Kuala_Lumpur";
const dayOf = (at: string | number) => new Date(at).toLocaleDateString("en-CA", { timeZone: zone });
const timeOf = (at: string) =>
  new Date(at).toLocaleString("en-GB", { timeZone: zone, day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

const accountLabel = (a: TelegramAccount) =>
  [a.name || "Name shows after their next message", a.username && `@${a.username}`, `no. ${String(a.chatId).slice(-4)}`].filter(Boolean).join(" · ");

export default function TeamActivityPage() {
  const data = useData()!;
  const isManager = data.users.find((u) => u.id === data.sessionId)?.role === "Sales Manager";
  const [telegram, setTelegram] = useState<Awaited<ReturnType<typeof loadTelegram>> | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const refresh = useCallback(
    () =>
      loadTelegram().then((loaded) => {
        setTelegram(loaded);
        setNow(Date.now());
      }),
    [],
  );

  // Stays up to date while the page is open.
  useEffect(() => {
    if (!isManager) return;
    refresh();
    const timer = setInterval(() => {
      reload();
      refresh();
    }, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [isManager, refresh]);

  if (!isManager) return <p className="text-sm text-slate-600">Only a Sales Manager can see this page.</p>;

  const today = dayOf(now);
  const people = data.users.filter((u) => u.active && u.role === "Sales Executive").sort((a, b) => a.name.localeCompare(b.name));
  const accounts = telegram?.accounts ?? [];
  const waiting = accounts.filter((a) => !a.memberId).length;
  const activities = data.leads.flatMap((l) => l.activities);

  async function link(memberId: string, value: string) {
    setError((await linkTelegram(memberId, value ? Number(value) : null)) ?? "");
    await refresh();
  }

  return (
    <>
      <PageHeader title="Team Activity" subtitle={`Overdue and pipeline as at ${formatDate(isoDate())}. Updates every 30 seconds.`} />

      {(error || telegram?.error) && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {error || telegram?.error}
        </p>
      )}

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-[44rem]">
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className={th}>Salesperson</th>
              <th className={th}>Follow-ups done today</th>
              <th className={th}>Overdue</th>
              <th className={th}>Pipeline value</th>
              <th className={th}>Telegram account</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {people.map((u) => {
              const open = data.leads.filter((l) => l.ownerId === u.id && isOpen(l));
              const overdue = open.filter(isOverdue).length;
              const done = activities.filter((a) => a.by === u.name && a.type !== "Note" && a.at && dayOf(a.at) === today).length;
              const linked = accounts.find((a) => a.memberId === u.id);
              return (
                <tr key={u.id}>
                  <td className={`${td} font-medium`}>{u.name}</td>
                  <td className={`${td} text-lg font-semibold ${done ? "text-emerald-700" : "text-slate-400"}`}>{done}</td>
                  <td className={`${td} text-lg font-semibold ${overdue ? "text-red-700" : "text-slate-400"}`}>{overdue}</td>
                  <td className={td}>{money(total(open))}</td>
                  <td className={td}>
                    <select
                      aria-label={`Telegram account for ${u.name}`}
                      value={linked?.chatId ?? ""}
                      onChange={(e) => link(u.id, e.target.value)}
                      disabled={!telegram}
                      className={`${inputClass} min-w-52`}
                    >
                      <option value="">Not linked</option>
                      {accounts.map((a) => (
                        <option key={a.chatId} value={a.chatId}>
                          {accountLabel(a)}
                          {a.memberId && a.memberId !== u.id && ` (now ${data.users.find((x) => x.id === a.memberId)?.name ?? "someone else"})`}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        Only linked accounts can use the bot. To link someone: ask them to message the bot, then pick the account with the number the bot gave them.
        {waiting > 0 && ` ${waiting} account${waiting === 1 ? " is" : "s are"} waiting to be linked. Link only people you know.`}
      </p>

      <h2 className="mt-8 mb-3 text-base font-semibold text-slate-900">Updates from Telegram</h2>
      <div className={`${card} overflow-x-auto`}>
        {!telegram?.log.length ? (
          <p className="px-4 py-6 text-sm text-slate-500">{telegram ? "No updates from Telegram yet." : "Loading…"}</p>
        ) : (
          <table className="w-full min-w-[40rem]">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className={th}>Time</th>
                <th className={th}>Who</th>
                <th className={th}>Lead</th>
                <th className={th}>What changed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {telegram.log.map((e) => (
                <tr key={e.id}>
                  <td className={`${td} whitespace-nowrap text-slate-500`}>{timeOf(e.at)}</td>
                  <td className={`${td} font-medium`}>{e.by}</td>
                  <td className={td}>
                    {e.leadId ? (
                      <Link href={`/leads/${e.leadId}`} className="text-brand-700 hover:underline">
                        {e.company}
                      </Link>
                    ) : (
                      e.company
                    )}
                  </td>
                  <td className={td}>
                    {e.changes.map((c) => (
                      <p key={c.field}>
                        <span className="text-slate-500">{c.field}:</span> {c.from && `${c.from} → `}
                        {c.to}
                      </p>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
