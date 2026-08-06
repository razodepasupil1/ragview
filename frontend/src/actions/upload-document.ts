"use server";

import { MAX_UPLOAD_SIZE_BYTES, SUPPORTED_MIME_TYPES } from "@/constants/config";

export interface UploadResult {
  success: boolean;
  documentId?: string;
  error?: string;
}

/**
 * Sprint 1: validates the file client never should have let through, and
 * defines the contract. Sprint 2: actually forwards to the FastAPI
 * /documents endpoint (chunk -> embed -> store) instead of the stub below.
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

  // TODO (Sprint 2): stream `file` to `${process.env.BACKEND_URL}/documents`,
  // store the returned document ID in Supabase, kick off the embedding job.
  console.warn("uploadDocument: validated but not yet forwarded to the backend (Sprint 2).");

  return { success: false, error: "Upload pipeline isn't wired up yet — see Sprint 2." };
}
