"use client";

import { useActionState } from "react";
import { uploadDocument, type UploadResult } from "@/actions/upload-document";
import { Button } from "@/components/ui/button";

const initialState: UploadResult = { success: false };

export function DocumentUpload() {
  const [state, formAction, isPending] = useActionState(
    async (_prev: UploadResult, formData: FormData) => uploadDocument(formData),
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label htmlFor="file" className="text-sm font-medium text-neutral-700">
        Upload a document
      </label>
      <input
        id="file"
        name="file"
        type="file"
        accept=".pdf,.pptx,.docx,.txt,.md"
        required
        className="rounded-md border border-neutral-300 px-3 py-2 text-sm
          file:mr-3 file:rounded file:border-0 file:bg-neutral-100 file:px-3 file:py-1.5
          file:text-sm file:font-medium hover:file:bg-neutral-200
          focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
      />
      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? "Uploading…" : "Upload"}
      </Button>
      {state.error && (
        <p role="status" className="text-sm text-neutral-500">
          {state.error}
        </p>
      )}
    </form>
  );
}
