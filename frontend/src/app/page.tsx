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
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-6 py-16">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-semibold text-neutral-900">Study Assistant</h1>
          <p className="text-sm text-neutral-500">
            Upload your own lecture notes or slides, then ask questions about
            them — every answer cites the page it came from.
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

      <div className="rounded-lg border border-neutral-200 p-6 shadow-sm">
        <DocumentUpload onUploaded={() => setRefreshKey((k) => k + 1)} />
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-medium text-neutral-700">Your documents</h2>
        <DocumentList refreshKey={refreshKey} />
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
