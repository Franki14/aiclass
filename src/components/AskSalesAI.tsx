"use client";

import { useEffect, useRef, useState } from "react";
import { todaysActions } from "@/lib/sales";
import { accessToken, useData } from "@/lib/store";
import { Button, inputClass } from "./ui";

type Message = { role: "user" | "model"; text: string; failed?: boolean };

export function AskSalesAI() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  // Names come from the signed-in data, so none are written in the public code.
  const data = useData();
  const top = todaysActions(data?.leads ?? [])[0]?.lead;
  const owner = data?.users.find((u) => u.id === top?.ownerId);
  const examples = [
    "Who should we follow up today?",
    "Which deals are at risk?",
    ...(owner ? [`What should ${owner.name} focus on?`] : []),
    ...(top ? [`Why is ${top.company} important?`] : []),
  ];

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, busy, open]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy) return;
    // Failed exchanges are not sent back as conversation history.
    const history = [...messages.filter((m, i) => !m.failed && !messages[i + 1]?.failed), { role: "user" as const, text }];
    setMessages((m) => [...m, { role: "user", text }]);
    setDraft("");
    setBusy(true);
    let reply: Message;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await accessToken()}` },
        body: JSON.stringify({ messages: history.map(({ role, text }) => ({ role, text })) }),
      });
      const result = await response.json();
      reply = response.ok ? { role: "model", text: result.answer } : { role: "model", text: result.error, failed: true };
    } catch {
      reply = { role: "model", text: "Something went wrong. Please try again.", failed: true };
    }
    setMessages((m) => [...m, reply]);
    setBusy(false);
  }

  if (!open)
    return (
      <Button onClick={() => setOpen(true)} className="fixed right-4 bottom-4 z-20 !rounded-full !px-5 !py-3 shadow-lg">
        Ask Sales AI
      </Button>
    );

  return (
    <section
      aria-label="Ask Sales AI"
      className="fixed right-4 bottom-4 z-20 flex h-[min(34rem,calc(100dvh-2rem))] w-[min(24rem,calc(100vw-2rem))] flex-col rounded-lg border border-slate-200 bg-white shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold">Ask Sales AI</h2>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close chat" className="cursor-pointer px-1 text-xl leading-none text-slate-400 hover:text-slate-700">
          ×
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {messages.length === 0 && (
          <>
            <p className="text-sm text-slate-500">Ask about your leads. Answers come from the data in this system; check important details on the lead page.</p>
            <div className="flex flex-col items-start gap-2">
              {examples.map((q) => (
                <button key={q} type="button" onClick={() => ask(q)} className="cursor-pointer rounded-full border border-slate-300 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50">
                  {q}
                </button>
              ))}
            </div>
          </>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex"}>
            <p
              className={`max-w-[90%] rounded-lg px-3 py-2 text-sm whitespace-pre-wrap ${
                m.role === "user" ? "bg-brand-600 text-white" : m.failed ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-800"
              }`}
            >
              {m.text}
            </p>
          </div>
        ))}
        {busy && <p className="text-sm text-slate-500">Thinking…</p>}
        <div ref={end} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(draft);
        }}
        className="flex gap-2 border-t border-slate-200 p-3"
      >
        <input autoFocus aria-label="Your question" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} placeholder="Type your question…" className={inputClass} />
        <Button type="submit" disabled={busy || !draft.trim()}>
          Send
        </Button>
      </form>
    </section>
  );
}
