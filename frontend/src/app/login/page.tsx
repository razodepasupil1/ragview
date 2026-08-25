"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";

export default function LoginPage() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const { signIn, signUp } = useAuth();
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const errorMessage = mode === "signin" ? await signIn(email, password) : await signUp(email, password);

    setBusy(false);
    if (errorMessage) {
      setError(errorMessage);
      return;
    }
    if (mode === "signup") {
      // Supabase's default config requires email confirmation before a
      // session exists — signUp succeeding doesn't mean signed in yet.
      setCheckEmail(true);
      return;
    }
    router.push("/");
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">
          {mode === "signin" ? "Sign in" : "Create an account"}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          Your documents and flashcards are private to your account.
        </p>
      </div>

      {checkEmail ? (
        <p className="rounded-md border border-neutral-200 p-4 text-sm text-neutral-700">
          Check <strong>{email}</strong> for a confirmation link, then come back and sign in.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-md border border-neutral-300 px-3 py-2 text-sm
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-md border border-neutral-300 px-3 py-2 text-sm
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <Button type="submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Sign up"}
          </Button>
        </form>
      )}

      <button
        onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setError(null); }}
        className="text-sm text-neutral-500 underline-offset-2 hover:underline
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
      >
        {mode === "signin" ? "Need an account? Sign up" : "Already have an account? Sign in"}
      </button>
    </main>
  );
}
