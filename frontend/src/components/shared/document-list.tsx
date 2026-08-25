"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listDocuments } from "@/lib/api";
import type { StudyDocument } from "@/types/document";

const STATUS_LABEL: Record<StudyDocument["status"], string> = {
  uploading: "Uploading",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
};

export function DocumentList({ refreshKey }: { refreshKey: number }) {
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;

    function load() {
      listDocuments()
        .then((docs) => {
          if (!cancelled) {
            setDocuments(docs);
            setState("ready");
          }
        })
        .catch(() => !cancelled && setState("error"));
    }

    load();
    const interval = setInterval(() => {
      setDocuments((current) => {
        if (current.some((d) => d.status === "processing")) load();
        else clearInterval(interval);
        return current;
      });
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [refreshKey]);

  if (state === "loading") {
    return <p className="text-sm text-neutral-400">Loading your documents…</p>;
  }

  if (state === "error") {
    return (
      <p className="text-sm text-neutral-500">
        Couldn&apos;t reach the backend. Check that it&apos;s running at the URL in
        <code className="mx-1 rounded bg-neutral-100 px-1">.env.local</code>.
      </p>
    );
  }

  if (documents.length === 0) {
    return (
      <p className="text-sm text-neutral-400">
        Nothing uploaded yet — add a PDF above to start a conversation with it.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {documents.map((doc) => (
        <li key={doc.id}>
          <Link
            href={`/documents/${doc.id}`}
            className="flex items-center justify-between rounded-md border border-neutral-200 px-4 py-3
              text-sm transition-colors hover:border-neutral-300 hover:bg-neutral-50
              focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <span className="truncate font-medium text-neutral-900">{doc.fileName}</span>
            <span
              className={
                doc.status === "ready"
                  ? "shrink-0 text-xs text-neutral-400"
                  : doc.status === "failed"
                    ? "shrink-0 text-xs text-red-600"
                    : "shrink-0 text-xs text-indigo-600"
              }
            >
              {STATUS_LABEL[doc.status]}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
