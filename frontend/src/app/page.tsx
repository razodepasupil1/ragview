"use client";

import { useState } from "react";
import { DocumentUpload } from "@/components/shared/document-upload";
import { DocumentList } from "@/components/shared/document-list";
import { RequireAuth } from "@/components/shared/require-auth";
import { useAuth } from "@/lib/auth-context";

function HomeContent() {
  const [refreshKey, setRefreshKey] = useState(0);
  const { user, signOut } = useAuth();

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-12">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-indigo-600">RagView</p>
          <h1 className="text-3xl font-semibold tracking-tight text-neutral-900">Study workspace</h1>
          <p className="text-sm text-neutral-500">
            Upload PDFs, chat with their contents, and create practice materials.
          </p>
        </div>
        <button
          onClick={signOut}
          className="shrink-0 rounded-md px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          title={user?.email}
        >
          Sign out
        </button>
      </div>

      <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-6">
        <DocumentUpload onUploaded={() => setRefreshKey((k) => k + 1)} />
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr]">
        <div className="flex flex-col gap-3">
          <h2 className="text-sm font-medium text-neutral-700">Your documents</h2>
          <DocumentList refreshKey={refreshKey} />
        </div>
      </div>
    </main>
  );
}

export default function Home() {
  return (
    <RequireAuth>
      <HomeContent />
    </RequireAuth>
  );
}
