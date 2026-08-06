import type { SupportedFormat } from "@/types/document";

/**
 * MVP scope: text-extractable formats only (Sprint 2-3).
 * Scanned/photographed notes need OCR — deliberately deferred, see the
 * root README's "what's stubbed" section.
 */
export const SUPPORTED_FORMATS: SupportedFormat[] = ["pdf", "pptx", "docx", "txt", "md"];

export const SUPPORTED_MIME_TYPES: Record<string, SupportedFormat> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
};

/**
 * Kept low on purpose: Supabase's free-tier storage cap is finite, and
 * uploaded files are only needed transiently before extraction — see
 * "storing extracted text, not raw files" in the README.
 */
export const MAX_UPLOAD_SIZE_MB = 25;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

/** Starting point for Sprint 2 — tune against real retrieval quality, not guesses. */
export const DEFAULT_CHUNK_SIZE_TOKENS = 500;
export const DEFAULT_CHUNK_OVERLAP_TOKENS = 50;
export const DEFAULT_RETRIEVAL_TOP_K = 5;
