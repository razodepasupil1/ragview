import { type NextRequest, NextResponse } from "next/server";

/**
 * Next.js 16 renamed middleware.ts to proxy.ts (the old convention now
 * warns as deprecated at build time) — a single root-level file either
 * way, not the `middleware/` folder the original spec listed. Group any
 * proxy-adjacent helpers (auth checks, header logic) under `src/lib/`
 * and import them here instead of splitting the entry point.
 *
 * Currently a pass-through. Sprint 4 will add the real auth-session check
 * once Supabase auth exists.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- kept for the Sprint 4 signature
export function proxy(request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
