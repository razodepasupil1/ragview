import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser-side Supabase client — safe to use in Client Components.
 * Uses the anon key, which is meant to be public; row-level security
 * (Sprint 4) is what actually protects data, not this key being secret.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

/**
 * Server-side client (Server Components / Server Actions) needs cookie
 * handling that differs per Next.js context, so it isn't stubbed here —
 * add it in Sprint 4 alongside auth, following @supabase/ssr's server
 * client docs. Wiring it before auth exists would just be dead code.
 */
