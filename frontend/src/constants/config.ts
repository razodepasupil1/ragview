import type { SupportedFormat } from "@/types/document";

export const SUPPORTED_FORMATS: SupportedFormat[] = ["pdf", "pptx", "docx", "txt", "md"];

export const SUPPORTED_MIME_TYPES: Record<string, SupportedFormat> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
};

export const MAX_UPLOAD_SIZE_MB = 25;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

export const DEFAULT_CHUNK_SIZE_CHARS = 2000;
export const DEFAULT_CHUNK_OVERLAP_CHARS = 200;
export const DEFAULT_RETRIEVAL_TOP_K = 5;
