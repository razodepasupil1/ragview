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
  embedding: number[] | null;
}

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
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
