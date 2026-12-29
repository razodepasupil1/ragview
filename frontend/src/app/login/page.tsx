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
  const { signIn, signUp } = useAuth();
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const errorMessage =
      mode === "signin"
        ? await signIn(email, password)
        : await signUp(email, password);

    setBusy(false);
    if (errorMessage) {
      setError(errorMessage);
      return;
    }
    router.push("/");
  }

  return (
    <main className="monochrome-page relative flex min-h-dvh w-full flex-1 items-center px-5 py-12 sm:px-8 p">
      <div className="grid w-full md:grid-cols-[1fr_420px] px-30">
        <div className="hidden flex-col justify-between py-12 pr-12 md:flex">
          <p className="font-display text-2xl text-neutral-900">RagView</p>
          <div>
            <p className="font-display text-5xl leading-[1.05] text-neutral-900">Study the source.<br />Not the summary.</p>
            <p className="mt-6 max-w-md text-sm leading-6 text-neutral-500">Private PDF chat with cited answers, quizzes, and flashcards.</p>
          </div>
          <p className="text-xs text-neutral-400">Your account keeps every study set private.</p>
        </div>
        <div className="py-10 md:border-l md:border-neutral-300 md:pl-12">
          <div className="mb-8">
            <h1 className="font-display text-3xl text-neutral-900">
              {mode === "signin" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="mt-2 text-sm text-neutral-500">
              {mode === "signin" ? "Sign in to continue your study workspace." : "Start building a private study workspace."}
            </p>
          </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="rounded-md border border-neutral-300 px-3 py-2 text-sm
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white
              focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-400"
          />
          <input
            type="password"
            required
            minLength={6}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-md border border-neutral-300 px-3 py-2 text-sm
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white
              focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-400"
          />
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Sign up"}
          </Button>
        </form>

      <button
        onClick={() => {
          setMode(mode === "signin" ? "signup" : "signin");
          setError(null);
        }}
        className="text-sm text-neutral-500 underline-offset-2 hover:underline active:text-neutral-900
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 rounded"
      >
        {mode === "signin"
          ? "Need an account? Sign up"
          : "Already have an account? Sign in"}
      </button>
        </div>
      </div>
    </main>
  );
}
