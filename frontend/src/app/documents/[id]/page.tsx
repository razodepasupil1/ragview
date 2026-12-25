"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, GraduationCap, MessageSquare } from "lucide-react";
import { getDocument } from "@/lib/api";
import { ChatInterface } from "@/components/shared/chat-interface";
import { StudyPanel } from "@/components/shared/study-panel";
import { RequireAuth } from "@/components/shared/require-auth";
import type { StudyDocument } from "@/types/document";

function DocumentChatContent() {
  const params = useParams<{ id: string }>();
  const [doc, setDoc] = useState<StudyDocument | null | "loading">("loading");
  const [tool, setTool] = useState<"chat" | "study">("chat");

  useEffect(() => {
    let cancelled = false;

    function load() {
      getDocument(params.id).then((d) => {
        if (cancelled) return;
        setDoc(d);
      });
    }

    load();
    const interval = setInterval(() => {
      setDoc((current) => {
        if (
          current &&
          current !== "loading" &&
          (current.status === "ready" || current.status === "failed")
        ) {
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
    <main className="mx-auto flex h-dvh w-full max-w-6xl flex-col bg-white">
      <header className="flex h-16 shrink-0 items-center gap-3 border-b border-neutral-200/80 bg-white/95 px-4 backdrop-blur sm:px-6">
        <Link
          href="/"
          aria-label="Back to documents"
          className="flex size-9 items-center justify-center rounded-xl text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-neutral-900">
            {doc === "loading"
              ? "Loading…"
              : doc === null
                ? "Document not found"
                : doc.fileName}
          </h1>
          {doc && doc !== "loading" && (
            <p className="mt-0.5 text-[11px] capitalize text-neutral-400">{doc.status}</p>
          )}
        </div>
        {doc && doc !== "loading" && doc.status === "ready" && (
          <nav className="ml-auto flex rounded-xl bg-neutral-100 p-1">
            {(["chat", "study"] as const).map((item) => (
              <button
                key={item}
                onClick={() => setTool(item)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  tool === item
                    ? "bg-white text-neutral-900 shadow-sm"
                    : "text-neutral-500 hover:text-neutral-800"
                }`}
              >
                {item === "chat" ? <MessageSquare className="size-3.5" /> : <GraduationCap className="size-3.5" />}
                {item === "study" ? "Quiz & cards" : "Chat"}
              </button>
            ))}
          </nav>
        )}
      </header>

      {doc === "loading" && <div className="flex-1" />}
      {doc === null && (
        <p className="p-6 text-sm text-neutral-500">
          This document doesn&apos;t exist, or the backend can&apos;t reach the
          database. Go back and try another.
        </p>
      )}
      {doc && doc !== "loading" && doc.status === "processing" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <p className="text-sm text-neutral-500">
            Extracting and embedding your document…
          </p>
          <p className="text-xs text-neutral-400">
            This updates automatically — no need to refresh.
          </p>
        </div>
      )}
      {doc && doc !== "loading" && doc.status === "failed" && (
        <p className="p-6 text-sm text-red-600">
          Processing failed — this can happen with scanned PDFs that have no
          text layer. Try a different file.
        </p>
      )}
      {doc && doc !== "loading" && doc.status === "ready" && (
        <div className="flex-1 overflow-hidden">
          {tool === "chat" ? (
            <ChatInterface documentId={doc.id} />
          ) : (
            <StudyPanel documentId={doc.id} />
          )}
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
