

import type { ApiDocument, StudyDocument } from "@/types/document";
import {
  MAX_UPLOAD_SIZE_BYTES,
  SUPPORTED_MIME_TYPES,
} from "@/constants/config";
import { getStoredToken } from "@/lib/auth-context";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://127.0.0.1:8000";

async function authHeaders(): Promise<Record<string, string>> {
  const token = getStoredToken();
  if (!token) throw new Error("Not signed in");
  return { Authorization: `Bearer ${token}` };
}

function toStudyDocument(doc: ApiDocument): StudyDocument {
  return {
    id: doc.id,
    fileName: doc.file_name,
    format: doc.format,
    status: doc.status,
    pageCount: doc.page_count,
    createdAt: doc.created_at,
  };
}

export async function listDocuments(): Promise<StudyDocument[]> {
  const res = await fetch(`${BACKEND_URL}/documents`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load documents (${res.status})`);
  const data: ApiDocument[] = await res.json();
  return data.map(toStudyDocument);
}

export async function getDocument(id: string): Promise<StudyDocument | null> {
  const res = await fetch(`${BACKEND_URL}/documents/${id}`, {
    headers: await authHeaders(),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to load document (${res.status})`);
  return toStudyDocument(await res.json());
}

export async function deleteDocument(id: string): Promise<void> {
  const res = await fetch(`${BACKEND_URL}/documents/${id}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to delete document (${res.status})`);
}

export interface UploadResult {
  success: boolean;
  documentId?: string;
  error?: string;
}

export async function uploadDocument(file: File): Promise<UploadResult> {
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

  const formData = new FormData();
  formData.append("file", file);

  try {
    console.log("BACKEND_URL:", BACKEND_URL);
    console.log("Uploading to:", `${BACKEND_URL}`);
    const res = await fetch(`${BACKEND_URL}/documents`, {
      method: "POST",
      headers: await authHeaders(),
      body: formData,
    });
    
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return {
        success: false,
        error: body?.detail ?? `Upload failed (${res.status})`,
      };
    }
    const data = await res.json();
    return { success: true, documentId: data.document_id };
  } catch {
    return {
      success: false,
      error:
        "Couldn't reach the backend — is it running, and are you signed in?",
    };
  }
}

export type ChatStreamEvent =
  | { type: "content"; delta: string }
  | {
      type: "done";
      cited_chunk_ids: string[];
      cited_pages: number[];
      provider: string;
      conversation_id: string;
      cited_source_pages: Record<string, number>;
    }
  | { type: "error"; message: string };

export async function getChatHistory(
  documentId: string,
  conversationId?: string | null,
): Promise<Array<{ role: "user" | "assistant"; content: string }>> {
  if (conversationId === null) return [];
  const query = conversationId ? `?conversation_id=${encodeURIComponent(conversationId)}` : "";
  const res = await fetch(`${BACKEND_URL}/chat/history/${documentId}${query}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load chat history (${res.status})`);
  return res.json();
}

export async function* streamChat(
  documentId: string,
  question: string,
  conversationId?: string | null,
): AsyncGenerator<ChatStreamEvent> {
  const res = await fetch(`${BACKEND_URL}/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({
      document_id: documentId,
      question,
      conversation_id: conversationId ?? null,
    }),
  });

  if (!res.ok || !res.body) {
    yield { type: "error", message: `Request failed (${res.status})` };
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      const line = frame.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      yield JSON.parse(line.slice("data: ".length)) as ChatStreamEvent;
    }

  }
}

export async function listConversations(
  documentId: string,
): Promise<Array<{ id: string; question: string; answer: string; updated_at: string }>> {
  const res = await fetch(`${BACKEND_URL}/chat/conversations/${documentId}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load conversations (${res.status})`);
  return res.json();
}

export async function deleteConversation(
  documentId: string,
  conversationId: string,
): Promise<void> {
  const res = await fetch(
    `${BACKEND_URL}/chat/conversations/${documentId}/${conversationId}`,
    {
      method: "DELETE",
      headers: await authHeaders(),
    },
  );
  if (!res.ok) throw new Error(`Failed to delete conversation (${res.status})`);
}

export interface QuizQuestion {
  question: string;
  choices: string[];
  correct_index: number;
}

export async function generateQuiz(
  documentId: string,
  numQuestions = 5,
): Promise<QuizQuestion[]> {
  const res = await fetch(
    `${BACKEND_URL}/documents/${documentId}/quiz?num_questions=${numQuestions}`,
    {
      method: "POST",
      headers: await authHeaders(),
    },
  );
  if (!res.ok) throw new Error(`Quiz generation failed (${res.status})`);
  const data = await res.json();
  return data.questions;
}

export interface Flashcard {
  id: string;
  document_id: string;
  front: string;
  back: string;
  source_page: number | null;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_review_date: string;
}

export async function generateFlashcards(
  documentId: string,
  numCards = 10,
): Promise<Flashcard[]> {
  const res = await fetch(
    `${BACKEND_URL}/documents/${documentId}/flashcards?num_cards=${numCards}`,
    {
      method: "POST",
      headers: await authHeaders(),
    },
  );
  if (!res.ok) throw new Error(`Flashcard generation failed (${res.status})`);
  const data = await res.json();
  return data.flashcards;
}

export async function getDueFlashcards(): Promise<Flashcard[]> {
  const res = await fetch(`${BACKEND_URL}/flashcards/due`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Failed to load due flashcards (${res.status})`);
  return res.json();
}

export async function reviewFlashcard(
  id: string,
  quality: number,
): Promise<void> {
  const res = await fetch(`${BACKEND_URL}/flashcards/${id}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ quality }),
  });
  if (!res.ok) throw new Error(`Review failed (${res.status})`);
}
