/**
 * Core domain types for the study assistant.
 * Keep these in sync with backend/app/models/schemas.py — the two aren't
 * generated from a shared source yet, which is fine at this scale, but is
 * worth revisiting (e.g. with a shared OpenAPI spec) if the project grows.
 */

export type DocumentStatus = "uploading" | "processing" | "ready" | "failed";

export type SupportedFormat = "pdf" | "pptx" | "docx" | "txt" | "md";

export interface StudyDocument {
  id: string;
  ownerId: string;
  fileName: string;
  format: SupportedFormat;
  status: DocumentStatus;
  pageCount: number | null;
  createdAt: string;
}

export interface DocumentChunk {
  id: string;
  documentId: string;
  content: string;
  pageNumber: number | null;
  /** Set once Sprint 2's embedding step runs. */
  embedding: number[] | null;
}

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  /** Chunk IDs this answer cited — powers the "source page" links. */
  citedChunkIds: string[];
  createdAt: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  choices: string[];
  correctIndex: number;
  sourceChunkId: string;
}
