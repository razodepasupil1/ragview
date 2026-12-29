"use client";

import { useState } from "react";
import { DocumentUpload } from "@/components/shared/document-upload";
import { DocumentList } from "@/components/shared/document-list";
import { RequireAuth } from "@/components/shared/require-auth";
import { useAuth } from "@/lib/auth-context";
import { FileText, LogOut } from "lucide-react";

function HomeContent() {
  const [refreshKey, setRefreshKey] = useState(0);
  const { user, signOut } = useAuth();

  return (
    <main className="monochrome-page relative flex min-h-dvh w-full flex-1 flex-col px-50 py-5 sm:px-8 sm:py-8 ">
      <header className="flex items-center justify-between border-b border-neutral-200/70 pb-5">
        <div className="flex items-center gap-3">
          <div>
            <p className="font-display text-xl text-black dark:text-white">RagView</p>
          </div>
        </div>
        <button
          onClick={signOut}
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-black transition hover:bg-neutral-100 hover:text-black active:bg-neutral-200 active:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 dark:text-white dark:hover:text-white dark:active:text-white"
          title={user?.email}
        >
          <LogOut className="size-3.5" />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </header>

      <section className="grid flex-1 gap-10 py-12 lg:grid-cols-[1.1fr_.9fr] lg:items-start lg:py-20 px-20">
        <div className="max-w-2xl ">

          <h1 className="font-display text-balance text-5xl leading-[1.02] text-neutral-900 sm:text-7xl">
            Read closely.
            <br />
            Remember more.
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-neutral-500">
            Upload a PDF, ask grounded questions, and turn the important ideas into quizzes and flashcards.
          </p>
        </div>

        <div className="py-6">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-neutral-900">Add a document</h2>
              <p className="mt-1 text-xs text-neutral-400">PDF, up to 25 MB</p>
            </div>
            <FileText className="size-5 text-neutral-900" />
          </div>
          <DocumentUpload onUploaded={() => setRefreshKey((k) => k + 1)} />
        </div>
      </section>

      <section className="py-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl text-neutral-900">Your documents</h2>
        </div>
        <div>
          <DocumentList refreshKey={refreshKey} />
        </div>
      </section>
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
