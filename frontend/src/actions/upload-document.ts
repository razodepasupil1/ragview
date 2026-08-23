"use server";

import { MAX_UPLOAD_SIZE_BYTES, SUPPORTED_MIME_TYPES } from "@/constants/config";

export interface UploadResult {
  success: boolean;
  documentId?: string;
  error?: string;
}

/**
 * As of Sprint 2, the backend's /documents endpoint is fully real
 * (extraction, chunking, embedding, pgvector storage all work). This
 * action still isn't wired to call it, on purpose — the frontend upload
 * flow (progress states, error handling, redirecting into a chat view)
 * is Sprint 3's "real chat UI" scope, not Sprint 2's. Test the backend
 * directly for now: see backend/README or curl the endpoint.
 */
export async function uploadDocument(formData: FormData): Promise<UploadResult> {
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return { success: false, error: "No file provided." };
  }
  if (!(file.type in SUPPORTED_MIME_TYPES)) {
    return { success: false, error: `Unsupported format: ${file.type || "unknown"}.` };
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return { success: false, error: "File is larger than the current 25MB limit." };
  }

  return { success: false, error: "Frontend wiring is Sprint 3 — the backend itself is ready, see /documents." };
}
