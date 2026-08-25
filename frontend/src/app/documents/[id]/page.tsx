"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { getDocument } from "@/lib/api";
import { ChatInterface } from "@/components/shared/chat-interface";
import { RequireAuth } from "@/components/shared/require-auth";
import type { StudyDocument } from "@/types/document";

function DocumentChatContent() {
  const params = useParams<{ id: string }>();
  const [doc, setDoc] = useState<StudyDocument | null | "loading">("loading");

  useEffect(() => {
    let cancelled = false;

    function load() {
      getDocument(params.id).then((d) => {
        if (cancelled) return;
        setDoc(d);
      });
    }

    load();
    // Async processing (Sprint 5) means "processing" can genuinely last
    // a while now — poll instead of making someone hit refresh by hand.
    // Stops once the doc is ready, failed, or gone.
    const interval = setInterval(() => {
      setDoc((current) => {
        if (current && current !== "loading" && (current.status === "ready" || current.status === "failed")) {
          clearInterval(interval);
        } else {
          load();
        }
        return current;
      });
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [params.id]);

  return (
    <main className="mx-auto flex h-screen w-full max-w-2xl flex-col">
      <header className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3">
        <Link
          href="/"
          className="rounded-md px-2 py-1 text-sm text-neutral-500 hover:bg-neutral-100
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        >
          ← Documents
        </Link>
        <h1 className="truncate text-sm font-medium text-neutral-900">
          {doc === "loading" ? "Loading…" : doc === null ? "Document not found" : doc.fileName}
        </h1>
      </header>

      {doc === "loading" && <div className="flex-1" />}
      {doc === null && (
        <p className="p-6 text-sm text-neutral-500">
          This document doesn&apos;t exist, or the backend can&apos;t reach the database. Go back and try another.
        </p>
      )}
      {doc && doc !== "loading" && doc.status === "processing" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <p className="text-sm text-neutral-500">Extracting and embedding your document…</p>
          <p className="text-xs text-neutral-400">This updates automatically — no need to refresh.</p>
        </div>
      )}
      {doc && doc !== "loading" && doc.status === "failed" && (
        <p className="p-6 text-sm text-red-600">
          Processing failed — this can happen with scanned PDFs that have no text layer. Try a different file.
        </p>
      )}
      {doc && doc !== "loading" && doc.status === "ready" && (
        <div className="flex-1 overflow-hidden">
          <ChatInterface documentId={doc.id} />
        </div>
      )}
    </main>
  );
}

export default function DocumentChatPage() {
  return (
    <RequireAuth>
      <DocumentChatContent />
    </RequireAuth>
  );
}
