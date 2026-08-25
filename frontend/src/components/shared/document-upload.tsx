"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { uploadDocument } from "@/lib/api";
import { Button } from "@/components/ui/button";

export function DocumentUpload({ onUploaded }: { onUploaded?: () => void }) {
  const [status, setStatus] = useState<"idle" | "uploading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const file = inputRef.current?.files?.[0];
    if (!file) return;

    setStatus("uploading");
    setError(null);

    const result = await uploadDocument(file);

    if (!result.success || !result.documentId) {
      setStatus("error");
      setError(result.error ?? "Upload failed for an unknown reason.");
      return;
    }

    setStatus("idle");
    if (inputRef.current) inputRef.current.value = "";
    onUploaded?.();
    router.push(`/documents/${result.documentId}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <label htmlFor="file" className="text-sm font-medium text-neutral-700">
        Upload a document
      </label>
      <input
        ref={inputRef}
        id="file"
        name="file"
        type="file"
        accept=".pdf"
        required
        className="rounded-md border border-neutral-300 px-3 py-2 text-sm
          file:mr-3 file:rounded file:border-0 file:bg-neutral-100 file:px-3 file:py-1.5
          file:text-sm file:font-medium hover:file:bg-neutral-200
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
      />
      <Button type="submit" disabled={status === "uploading"} className="self-start">
        {status === "uploading" ? "Uploading…" : "Upload"}
      </Button>
      {status === "uploading" && (
        <p className="text-xs text-neutral-400">
          Extracting, chunking, and embedding — this happens inline for now
          (Sprint 5 moves it to a background job), so a long PDF can take a
          little while.
        </p>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <p className="text-xs text-neutral-400">PDF only for now — other formats are Sprint 3&#39;s next widening.</p>
    </form>
  );
}
