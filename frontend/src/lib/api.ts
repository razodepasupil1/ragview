/**
 * Sprint 3 architecture change from Sprint 1/2: the browser now calls the
 * FastAPI backend directly (via NEXT_PUBLIC_BACKEND_URL) instead of going
 * through a Next.js Server Action. Reason: streaming chat has to update
 * the UI token-by-token as it arrives, and Server Actions aren't built
 * for streaming a response back to a Client Component the way a plain
 * fetch + ReadableStream is.
 *
 * Sprint 4 addition: every call now attaches the current Supabase session's
 * access token as `Authorization: Bearer <token>`. Fetched fresh per call
 * rather than cached, since a cached token can expire mid-session and a
 * silently-expired token would just produce confusing 401s instead of
 * Supabase's client transparently refreshing it first.
 */

import type { ApiDocument, StudyDocument } from "@/types/document";
import { MAX_UPLOAD_SIZE_BYTES, SUPPORTED_MIME_TYPES } from "@/constants/config";
import { createClient } from "@/lib/supabase";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8000";

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("Not signed in");
  return { Authorization: `Bearer ${data.session.access_token}` };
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
  const res = await fetch(`${BACKEND_URL}/documents`, { headers: await authHeaders() });
  if (!res.ok) throw new Error(`Failed to load documents (${res.status})`);
  const data: ApiDocument[] = await res.json();
  return data.map(toStudyDocument);
}

export async function getDocument(id: string): Promise<StudyDocument | null> {
  const res = await fetch(`${BACKEND_URL}/documents/${id}`, { headers: await authHeaders() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Failed to load document (${res.status})`);
  return toStudyDocument(await res.json());
}

export interface UploadResult {
  success: boolean;
  documentId?: string;
  error?: string;
}

export async function uploadDocument(file: File): Promise<UploadResult> {
  if (!(file.type in SUPPORTED_MIME_TYPES)) {
    return { success: false, error: `Unsupported format: ${file.type || "unknown"}.` };
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return { success: false, error: "File is larger than the current 25MB limit." };
  }

  const formData = new FormData();
  formData.append("file", file);

  try {
    const res = await fetch(`${BACKEND_URL}/documents`, {
      method: "POST",
      headers: await authHeaders(),
      body: formData,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      return { success: false, error: body?.detail ?? `Upload failed (${res.status})` };
    }
    const data = await res.json();
    return { success: true, documentId: data.document_id };
  } catch {
    return { success: false, error: "Couldn't reach the backend — is it running, and are you signed in?" };
  }
}

export type ChatStreamEvent =
  | { type: "content"; delta: string }
  | { type: "done"; cited_chunk_ids: string[]; cited_pages: number[]; provider: string }
  | { type: "error"; message: string };

/**
 * Parses a fetch() response body as Server-Sent Events. Not using the
 * browser's native EventSource here — it's GET-only, and this needs a
 * POST body (the question) and a custom Authorization header, neither
 * of which EventSource supports.
 */
export async function* streamChat(documentId: string, question: string): AsyncGenerator<ChatStreamEvent> {
  const res = await fetch(`${BACKEND_URL}/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ document_id: documentId, question }),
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

export interface QuizQuestion {
  question: string;
  choices: string[];
  correct_index: number;
}

export async function generateQuiz(documentId: string, numQuestions = 5): Promise<QuizQuestion[]> {
  const res = await fetch(`${BACKEND_URL}/documents/${documentId}/quiz?num_questions=${numQuestions}`, {
    method: "POST",
    headers: await authHeaders(),
  });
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

export async function generateFlashcards(documentId: string, numCards = 10): Promise<Flashcard[]> {
  const res = await fetch(`${BACKEND_URL}/documents/${documentId}/flashcards?num_cards=${numCards}`, {
    method: "POST",
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error(`Flashcard generation failed (${res.status})`);
  const data = await res.json();
  return data.flashcards;
}

export async function getDueFlashcards(): Promise<Flashcard[]> {
  const res = await fetch(`${BACKEND_URL}/flashcards/due`, { headers: await authHeaders() });
  if (!res.ok) throw new Error(`Failed to load due flashcards (${res.status})`);
  return res.json();
}

export async function reviewFlashcard(id: string, quality: number): Promise<void> {
  const res = await fetch(`${BACKEND_URL}/flashcards/${id}/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ quality }),
  });
  if (!res.ok) throw new Error(`Review failed (${res.status})`);
}
