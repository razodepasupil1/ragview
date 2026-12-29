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
        Choose a PDF
      </label>
      <input
        ref={inputRef}
        id="file"
        name="file"
        type="file"
        accept=".pdf"
        required
        className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900
          file:mr-3 file:rounded-lg file:border file:border-neutral-300 file:bg-white file:px-3 file:py-1.5
          file:text-sm file:font-medium file:text-neutral-900 hover:file:bg-neutral-100 active:file:bg-neutral-200
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white
          focus-visible:ring-offset-2 focus-visible:ring-offset-neutral-400"
      />
      <Button type="submit" variant="secondary" disabled={status === "uploading"} className="self-start">
        {status === "uploading" ? "Uploading…" : "Upload"}
      </Button>
      {status === "uploading" && (
        <p className="text-xs text-neutral-400">
          Extracting...
        </p>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      
    </form>
  );
}
