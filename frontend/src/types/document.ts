export type DocumentStatus = "uploading" | "processing" | "ready" | "failed";
export type SupportedFormat = "pdf" | "pptx" | "docx" | "txt" | "md";

export interface StudyDocument {
  id: string;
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
  embedding: number[] | null;
}

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  citedPages: number[];
  provider?: string;
  isStreaming?: boolean;
}

export interface QuizQuestion {
  id: string;
  question: string;
  choices: string[];
  correctIndex: number;
  sourceChunkId: string;
}

// Raw shapes as the FastAPI backend actually returns them (snake_case) —
// kept separate from the camelCase types above so the mapping from one
// to the other happens in exactly one place (lib/api.ts).
export interface ApiDocument {
  id: string;
  file_name: string;
  format: SupportedFormat;
  status: DocumentStatus;
  page_count: number | null;
  created_at: string;
}
