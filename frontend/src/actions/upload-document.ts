"use server";

import {
  MAX_UPLOAD_SIZE_BYTES,
  SUPPORTED_MIME_TYPES,
} from "@/constants/config";

export interface UploadResult {
  success: boolean;
  documentId?: string;
  error?: string;
}

export async function uploadDocument(
  formData: FormData,
): Promise<UploadResult> {
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return { success: false, error: "No file provided." };
  }

  if (!(file.type in SUPPORTED_MIME_TYPES)) {
    return {
      success: false,
      error: `Unsupported format: ${file.type || "unknown"}.`,
    };
  }

  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      success: false,
      error: "File is larger than the current 25MB limit.",
    };
  }

  return {
    success: false,
    error: "Upload pipeline isn't wired up yet — see Sprint 2.",
  };
}
