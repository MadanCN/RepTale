"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { loginEmail } from "@/lib/login";
import { Logo } from "@/components/Logo";

export default function LoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail(login), password: pin });
    setBusy(false);
    if (error) return setError("That phone number and PIN don't match. Ask your gym to reset your PIN.");
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="grid min-h-screen place-items-center p-6">
      <form onSubmit={submit} className="card w-full max-w-sm p-8 shadow-sm">
        <Logo className="text-xl" />
        <h1 className="mt-6 text-xl font-bold">Sign in</h1>
        <p className="mt-1 text-sm text-muted">Use the phone number and PIN your gym gave you.</p>
        <label className="label mt-6" htmlFor="login">Phone number or email</label>
        <input id="login" className="input" inputMode="tel" autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="98765 43210" required />
        <label className="label mt-4" htmlFor="pin">PIN or password</label>
        <input id="pin" className="input" type="password" autoComplete="current-password" value={pin} onChange={(e) => setPin(e.target.value)} required />
        {error && <p className="mt-3 text-sm text-bad" role="alert">{error}</p>}
        <button className="btn-primary mt-6 w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
