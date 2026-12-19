"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, card, Field, inputClass } from "@/components/ui";
import { signIn, useData } from "@/lib/store";

export default function LoginPage() {
  const router = useRouter();
  const data = useData();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const problem = await signIn(String(f.get("email")).trim(), String(f.get("password")));
    setBusy(false);
    if (problem) return setError(problem);
    router.push("/");
  }

  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <span className="mx-auto grid size-11 place-items-center rounded-lg bg-brand-600 text-lg font-bold text-white">A</span>
          <h1 className="mt-3 text-xl font-semibold">Sales Action System</h1>
          <p className="text-sm text-slate-500">ABC SDN BHD</p>
        </div>
        <form onSubmit={submit} className={`${card} space-y-4 p-6`}>
          <Field label="Email">
            <input name="email" type="email" required autoComplete="username" className={inputClass} />
          </Field>
          <Field label="Password">
            <input name="password" type="password" required autoComplete="current-password" className={inputClass} />
          </Field>
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <Button type="submit" className="w-full" disabled={!data || busy}>
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-500">No account? Ask your Sales Manager.</p>
      </div>
    </main>
  );
}
