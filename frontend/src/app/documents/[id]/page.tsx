"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, GraduationCap, MessageSquare, Trash2 } from "lucide-react";
import { deleteConversation, getDocument, listConversations } from "@/lib/api";
import { ChatInterface } from "@/components/shared/chat-interface";
import { StudyPanel } from "@/components/shared/study-panel";
import { RequireAuth } from "@/components/shared/require-auth";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import type { ConversationSummary, StudyDocument } from "@/types/document";

function DocumentChatContent() {
  const params = useParams<{ id: string }>();
  const [doc, setDoc] = useState<StudyDocument | null | "loading">("loading");
  const [tool, setTool] = useState<"chat" | "study">("chat");
  const [currentConversation, setCurrentConversation] = useState<ConversationSummary | null>(null);
  const [history, setHistory] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  async function removeConversation(conversationId: string) {
    if (!window.confirm("Delete this conversation?")) return;
    setDeletingConversationId(conversationId);
    try {
      await deleteConversation(params.id, conversationId);
      setHistory((current) => current.filter((item) => item.id !== conversationId));
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setCurrentConversation(null);
      }
    } catch {
      window.alert("Couldn't delete the conversation.");
    } finally {
      setDeletingConversationId(null);
    }
  }

  useEffect(() => {
    listConversations(params.id)
      .then((conversations) => {
        setHistory(
          conversations.map((conversation) => ({
            id: conversation.id,
            question: conversation.question,
            answer: conversation.answer,
            status: "complete",
            updatedAt: conversation.updated_at,
          })),
        );
      })
      .catch(() => setHistory([]));
  }, [params.id]);

  useEffect(() => {
    let cancelled = false;

    function load() {
      getDocument(params.id).then((d) => {
        if (cancelled) return;
        setDoc(d);
      });
    }

    load();
    const interval = setInterval(() => {
      setDoc((current) => {
        if (
          current &&
          current !== "loading" &&
          (current.status === "ready" || current.status === "failed")
        ) {
          clearInterval(interval);
        } else {
          load();
        }
        return current;
      });
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [params.id]);

  return (
    <main className="flex h-dvh w-full flex-col bg-white">
      <header className="flex min-h-16 shrink-0 flex-wrap items-center gap-3 border-b border-neutral-200/80 bg-white px-4 py-2 sm:h-16 sm:flex-nowrap sm:py-0 sm:px-6">
        <Link
          href="/"
          aria-label="Back to documents"
          className="flex size-9 items-center justify-center rounded-xl text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900 active:bg-neutral-200 active:text-neutral-900
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold text-neutral-900">
            {doc === "loading"
              ? "Loading…"
              : doc === null
                ? "Document not found"
                : doc.fileName}
          </h1>
          {doc && doc !== "loading" && (
            <p className="mt-0.5 text-[11px] capitalize text-neutral-400">{doc.status}</p>
          )}
        </div>
        {doc && doc !== "loading" && doc.status === "ready" && (
          <nav className="order-3 ml-auto flex w-full justify-end gap-4 sm:order-none sm:w-auto">
            {(["chat", "study"] as const).map((item) => (
              <button
                key={item}
                onClick={() => setTool(item)}
                className={`flex items-center gap-1.5 border-b-2 px-1 py-2 text-xs font-medium transition ${
                  tool === item
                    ? "border-neutral-900 text-neutral-900 hover:bg-neutral-100 active:bg-neutral-100"
                    : "border-transparent text-neutral-500 hover:text-neutral-800 active:text-neutral-900"
                }`}
              >
                {item === "chat" ? <MessageSquare className="size-3.5" /> : <GraduationCap className="size-3.5" />}
                {item === "study" ? "Quiz & cards" : "Chat"}
              </button>
            ))}
          </nav>
        )}
        {doc && doc !== "loading" && doc.status === "ready" && (
          <div className="order-2 ml-auto sm:order-none sm:ml-2">
            <ThemeToggle inline />
          </div>
        )}
      </header>

      {doc === "loading" && <div className="flex-1" />}
      {doc === null && (
        <p className="p-6 text-sm text-neutral-500">
          This document doesn&apos;t exist, or the backend can&apos;t reach the
          database. Go back and try another.
        </p>
      )}
      {doc && doc !== "loading" && doc.status === "processing" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <p className="text-sm text-neutral-500">
            Extracting and embedding your document…
          </p>
          <p className="text-xs text-neutral-400">
            This updates automatically — no need to refresh.
          </p>
        </div>
      )}
      {doc && doc !== "loading" && doc.status === "failed" && (
        <p className="p-6 text-sm text-red-600">
          Processing failed — this can happen with scanned PDFs that have no
          text layer. Try a different file.
        </p>
      )}
      {doc && doc !== "loading" && doc.status === "ready" && (
        <div className="flex-1 overflow-hidden">
          {tool === "chat" ? (
            <div
              className={`relative grid h-full md:grid-rows-none ${
                sidebarOpen
                  ? "grid-rows-[auto_minmax(0,1fr)]"
                  : "grid-rows-[0_minmax(0,1fr)]"
              } ${
                sidebarOpen ? "md:grid-cols-[280px_minmax(0,1fr)]" : "md:grid-cols-[48px_minmax(0,1fr)]"
              }`}
            >
              <aside
                className={`sidebar-panel flex flex-col overflow-hidden border-b border-neutral-200 bg-neutral-50 px-4 transition-all md:max-h-none md:border-b-0 md:border-r md:py-5 ${
                  sidebarOpen
                    ? "max-h-64 py-4 opacity-100 md:w-[280px]"
                    : "sidebar-collapsed max-h-0 border-b-0 py-0 opacity-100 md:w-12 md:border-r md:px-0"
                }`}
              >
                <div
                  className={`sidebar-top-row flex items-center gap-3 transition-all ${
                    sidebarOpen ? "justify-between" : "justify-center md:w-12"
                  }`}
                >
                  <p
                    className={`font-display text-xl text-neutral-900 transition-opacity ${
                      sidebarOpen ? "opacity-100" : "pointer-events-none opacity-0 md:hidden"
                    }`}
                  >
                    RagView
                  </p>
                  <button
                    type="button"
                    onClick={() => setSidebarOpen((open) => !open)}
                    aria-label={sidebarOpen ? "Collapse conversation sidebar" : "Expand conversation sidebar"}
                    title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
                    className={`flex size-8 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-500 shadow-sm hover:bg-neutral-100 hover:text-neutral-900 active:bg-neutral-200 ${
                      sidebarOpen ? "" : "fixed left-2 top-2 md:left-2 md:top-20"
                    }`}
                  >
                    {sidebarOpen ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}
                  </button>
                </div>
                <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400">Conversations</p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveConversationId(null);
                    setCurrentConversation(null);
                  }}
                  className="study-primary mt-3 rounded-lg px-3 py-2.5 text-sm font-medium"
                >
                  + New chat
                </button>
                {currentConversation && (
                  <div className="mt-5 border-b border-neutral-200 pb-4">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-400">Current</p>
                    <p className="line-clamp-2 text-sm font-medium text-neutral-900">{currentConversation.question}</p>
                  </div>
                )}
                {!currentConversation && activeConversationId && history.find((item) => item.id === activeConversationId) && (
                  <div className="mt-5 flex items-start gap-2 border-b border-neutral-200 pb-4">
                    <div className="min-w-0 flex-1">
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-400">Current</p>
                      <p className="line-clamp-2 text-sm font-medium text-neutral-900">
                        {history.find((item) => item.id === activeConversationId)?.question}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeConversation(activeConversationId)}
                      disabled={deletingConversationId === activeConversationId}
                      aria-label="Delete current conversation"
                      title="Delete current conversation"
                      className="flex size-8 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-red-50 hover:text-red-600 active:bg-red-100 active:text-red-700 disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                )}
                <div className="mt-6 min-h-0 flex-1 overflow-y-auto">
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-400">History</p>
                  {history.filter((item) => item.id !== activeConversationId).map((conversation) => (
                    <div key={conversation.id} className="group flex items-center border-b border-neutral-200">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveConversationId(conversation.id);
                          setCurrentConversation(null);
                        }}
                        className="min-w-0 flex-1 py-3 text-left hover:bg-neutral-100 active:bg-neutral-200"
                      >
                        <p className="line-clamp-2 text-xs font-medium text-neutral-700">{conversation.question}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeConversation(conversation.id)}
                        disabled={deletingConversationId === conversation.id}
                        aria-label={`Delete conversation: ${conversation.question}`}
                        title="Delete conversation"
                        className="ml-1 flex size-8 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-red-50 hover:text-red-600 active:bg-red-100 active:text-red-700 disabled:opacity-50"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                  {history.length <= 1 && (
                    <p className="text-xs leading-5 text-neutral-400">Earlier conversations will appear here.</p>
                  )}
                </div>
              </aside>
              <ChatInterface
                key={activeConversationId ?? "new"}
                documentId={doc.id}
                conversationId={activeConversationId}
                onConversationCreated={setActiveConversationId}
                onConversationUpdate={(conversation) => {
                  if (conversation.status === "streaming") {
                    setCurrentConversation(conversation);
                    return;
                  }
                  setCurrentConversation(null);
                  setHistory((current) => [
                    conversation,
                    ...current.filter((item) => item.id !== conversation.id),
                  ]);
                }}
              />
            </div>
          ) : (
            <StudyPanel documentId={doc.id} />
          )}
        </div>
      )}
    </main>
  );
}

export default function DocumentChatPage() {
  return (
    <RequireAuth>
      <DocumentChatContent />
    </RequireAuth>
  );
}
