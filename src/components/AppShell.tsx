"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { AskSalesAI } from "./AskSalesAI";
import { reload, signOut, useData } from "@/lib/store";

const nav = [
  { href: "/", label: "Overview", icon: "M3 13h8V3H3zm10 8h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z" },
  { href: "/leads", label: "Leads", icon: "M4 5h16M4 12h16M4 19h10" },
  { href: "/activity", label: "Team Activity", icon: "M3 12h4l3-8 4 16 3-8h4", managerOnly: true },
  { href: "/users", label: "Users", icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10a7 7 0 0 1 14 0M17 4a4 4 0 0 1 0 7M18 14a7 7 0 0 1 4 7" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const data = useData();
  const router = useRouter();
  const pathname = usePathname();
  const me = data?.users.find((u) => u.id === data.sessionId && u.active);
  const signedOut = !!data && !me;

  useEffect(() => {
    if (signedOut) router.replace("/login");
  }, [signedOut, router]);

  if (data?.error && !me)
    return (
      <p role="alert" className="p-8 text-sm text-red-700">
        Could not load data: {data.error}{" "}
        <button type="button" className="cursor-pointer underline" onClick={() => reload()}>
          Try again
        </button>
      </p>
    );
  if (!me) return <p className="p-8 text-sm text-slate-500">Loading…</p>;

  return (
    <div className="min-h-screen md:flex">
      <aside className="flex flex-col border-b border-slate-200 bg-white md:sticky md:top-0 md:h-screen md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <div className="flex items-center gap-2.5 px-5 py-4">
          <span className="grid size-8 place-items-center rounded-md bg-brand-600 text-sm font-bold text-white">A</span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">ABC SDN BHD</p>
            <p className="text-xs text-slate-500">Sales Action System</p>
          </div>
        </div>
        <nav className="flex flex-wrap gap-1 px-3 pb-2 md:flex-col md:flex-nowrap">
          {nav.filter((item) => !item.managerOnly || me.role === "Sales Manager").map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium ${active ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"}`}
              >
                <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={item.icon} />
                </svg>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 md:block">
          <div>
            <p className="text-sm font-medium">{me.name}</p>
            <p className="text-xs text-slate-500">{me.role}</p>
          </div>
          <div className="flex gap-3 text-xs font-medium md:mt-2">
            <button type="button" className="cursor-pointer text-brand-700 hover:underline" onClick={() => signOut()}>
              Sign out
            </button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 pt-6 pb-24 md:px-8">
        <div className="mx-auto max-w-6xl">
          {data!.error && (
            <p role="alert" className="mb-4 text-sm text-red-700">
              Could not refresh: {data!.error}
            </p>
          )}
          {children}
        </div>
      </main>
      <AskSalesAI key={me.id} />
    </div>
  );
}
