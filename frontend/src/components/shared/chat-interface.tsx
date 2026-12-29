"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { Bot, Check, Copy, Send } from "lucide-react";
import { getChatHistory, streamChat } from "@/lib/api";
import type { ChatMessage, ConversationSummary } from "@/types/document";

let idCounter = 0;
const nextId = () => `msg-${++idCounter}-${Date.now()}`;

function formatCitationMarkers(
  content: string,
  sourcePages: Record<string, number> | undefined,
  citedPages: number[],
) {
  const normalized = content.replace(
    /(^|\n)[*][\u00a0\u202f ]+(?=\S)/g,
    "$1- ",
  );
  return normalized.replace(/【(\d+)(?:†L\d+(?:-L\d+)?)?】/g, (_marker, source) => {
    const sourceNumber = Number(source);
    const page =
      sourcePages?.[source] ??
      citedPages[sourceNumber - 1] ??
      citedPages[0];
    return page ? `[Page ${page}](#page-${page})` : "";
  });
}

export function ChatInterface({
  documentId,
  conversationId,
  onConversationUpdate,
  onConversationCreated,
}: {
  documentId: string;
  conversationId?: string | null;
  onConversationUpdate?: (conversation: ConversationSummary) => void;
  onConversationCreated?: (conversationId: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const streamingAnswerRef = useRef("");
  const pendingAnswerRef = useRef("");
  const displayedAnswerRef = useRef("");
  const writerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writerRunningRef = useRef(false);
  const streamActiveRef = useRef(false);

  function startWriter(assistantId: string) {
    if (writerRunningRef.current) return;
    writerRunningRef.current = true;

    const tick = () => {
      if (!pendingAnswerRef.current) {
        writerRunningRef.current = false;
        writerTimerRef.current = null;
        return;
      }

      const longAnswer = pendingAnswerRef.current.length > 120;
      const chunkSize = longAnswer ? 2 : 1;
      const chars = pendingAnswerRef.current.slice(0, chunkSize);
      pendingAnswerRef.current = pendingAnswerRef.current.slice(chars.length);
      displayedAnswerRef.current += chars;
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: displayedAnswerRef.current } : m)),
      );
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
      writerTimerRef.current = setTimeout(tick, longAnswer ? 12 : 18);
    };

    writerTimerRef.current = setTimeout(tick, 80);
  }

  async function waitForWriting() {
    while (pendingAnswerRef.current || writerRunningRef.current) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  useEffect(() => {
    let active = true;
    getChatHistory(documentId, conversationId)
      .then((history) => {
        if (!active) return;
        if (streamActiveRef.current) return;
        setMessages(
          history.map((message) => ({
            id: nextId(),
            role: message.role,
            content: message.content,
            citedPages: [],
          })),
        );
      })
      .catch(() => {
        // Keep the chat usable if history cannot be loaded.
      });
    return () => {
      active = false;
    };
  }, [documentId, conversationId]);

  useEffect(() => {
    return () => {
      if (writerTimerRef.current) clearTimeout(writerTimerRef.current);
      writerRunningRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!textareaRef.current) return;
    textareaRef.current.style.height = "0px";
    textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
  }, [input]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const question = input.trim();
    if (!question || isStreaming) return;

    setInput("");
    streamActiveRef.current = true;
    streamingAnswerRef.current = "";
    pendingAnswerRef.current = "";
    displayedAnswerRef.current = "";
    onConversationUpdate?.({
      id: "current",
      question,
      answer: "",
      status: "streaming",
    });
    setMessages((prev) => [...prev, { id: nextId(), role: "user", content: question, citedPages: [] }]);

    const assistantId = nextId();
    setMessages((prev) => [
      ...prev,
      { id: assistantId, role: "assistant", content: "", citedPages: [], isStreaming: true },
    ]);
    setIsStreaming(true);

    const updateAssistant = (patch: Partial<ChatMessage>) => {
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, ...patch } : m)));
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    try {
      for await (const event of streamChat(documentId, question, conversationId)) {
        if (event.type === "content") {
          streamingAnswerRef.current += event.delta;
          pendingAnswerRef.current += event.delta;
          startWriter(assistantId);
          onConversationUpdate?.({
            id: "current",
            question,
            answer: streamingAnswerRef.current,
            status: "streaming",
          });
          bottomRef.current?.scrollIntoView({ behavior: "smooth" });
        } else if (event.type === "done") {
          await waitForWriting();
          updateAssistant({
            citedPages: event.cited_pages,
            citedSourcePages: event.cited_source_pages,
            provider: event.provider,
            isStreaming: false,
          });
          onConversationUpdate?.({
            id: event.conversation_id,
            question,
            answer: streamingAnswerRef.current,
            status: "complete",
          });
          onConversationCreated?.(event.conversation_id);
        } else if (event.type === "error") {
          await waitForWriting();
          updateAssistant({ content: `Couldn't get an answer: ${event.message}`, isStreaming: false });
          onConversationUpdate?.({
            id: "current",
            question,
            answer: `Couldn't get an answer: ${event.message}`,
            status: "complete",
          });
        }
      }
    } catch {
      await waitForWriting();
      updateAssistant({ content: "Something went wrong reaching the backend.", isStreaming: false });
      onConversationUpdate?.({
        id: "current",
        question,
        answer: "Something went wrong reaching the backend.",
        status: "complete",
      });
    } finally {
      streamActiveRef.current = false;
      setIsStreaming(false);
    }
  }

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-4xl flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-7 sm:px-8">
        {messages.length === 0 && (
          <div className="mx-auto flex min-h-[70%] max-w-2xl flex-col items-center justify-center text-center">
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-700">Document chat</p>
            <h2 className="font-display text-3xl text-neutral-900">What would you like to know?</h2>
            <p className="mt-2 max-w-md text-sm leading-6 text-neutral-500">
              Ask questions about this document and get answers grounded in the PDF with cited pages.
            </p>
            <div className="mt-7 grid w-full gap-2 sm:grid-cols-3">
              {[
                "Summarize this document",
                "What are the key points?",
                "Explain the main concepts",
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    setInput(prompt);
                    textareaRef.current?.focus();
                  }}
                  className="rounded-md border border-neutral-200 bg-white px-3 py-3 text-left text-sm text-neutral-700 transition hover:border-neutral-500 active:bg-neutral-100 active:text-neutral-900"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          {messages.map((m) => (
            <MessageBubble
              key={m.id}
              message={m}
              copied={copiedId === m.id}
              onCopy={async () => {
                await navigator.clipboard.writeText(m.content);
                setCopiedId(m.id);
                window.setTimeout(() => setCopiedId((current) => current === m.id ? null : current), 1600);
              }}
            />
          ))}
        </div>
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="shrink-0 px-4 pb-4 pt-3 sm:px-8 sm:pb-5">
        <div className="mx-auto flex max-w-2xl items-end gap-2 rounded-md border border-neutral-300 bg-white p-1.5 transition focus-within:border-neutral-900 focus-within:ring-2 focus-within:ring-neutral-900">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (input.trim() && !isStreaming) e.currentTarget.form?.requestSubmit();
              }
            }}
            rows={1}
            placeholder="Ask a question..."
            disabled={isStreaming}
            className="max-h-32 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2 text-sm leading-5 outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="Send message"
            className="mb-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-transparent text-neutral-900 transition hover:bg-neutral-100 hover:text-neutral-900 active:bg-neutral-200 disabled:text-neutral-300"
          >
            <Send className="size-4" />
          </button>
        </div>
        <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-neutral-400">
          AI can make mistakes. Verify important details against the document.
        </p>
      </form>
    </div>
  );
}

function MessageBubble({
  message,
  copied,
  onCopy,
}: {
  message: ChatMessage;
  copied: boolean;
  onCopy: () => void;
}) {
  const isUser = message.role === "user";
  return (
    <div className={`group flex items-start gap-3 ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-white shadow-sm">
          <Bot className="size-4" />
        </div>
      )}
      <div className={isUser ? "max-w-[78%]" : "min-w-0 max-w-[85%] flex-1"}>
        <div
          className={
            isUser
              ? "rounded-[20px] rounded-br-md bg-neutral-900 px-4 py-3 text-sm leading-6 text-white shadow-sm"
              : "rounded-[20px] rounded-tl-md border border-neutral-200/80 bg-white px-5 py-4 text-sm leading-6 text-neutral-800 shadow-sm"
          }
        >
        {isUser ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div className="break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkBreaks]}
              components={{
                p: ({ children }) => <p className="mb-2 whitespace-pre-wrap last:mb-0">{children}</p>,
                strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
                ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
                li: ({ children }) => <li className="pl-0.5">{children}</li>,
                h1: ({ children }) => <h1 className="mb-2 mt-3 text-lg font-semibold first:mt-0">{children}</h1>,
                h2: ({ children }) => <h2 className="mb-2 mt-3 text-base font-semibold first:mt-0">{children}</h2>,
                h3: ({ children }) => <h3 className="mb-2 mt-3 text-sm font-semibold first:mt-0">{children}</h3>,
                hr: () => <hr className="my-4 border-neutral-300" />,
                pre: ({ children }) => (
                  <pre className="my-3 overflow-x-auto rounded-md bg-neutral-900 p-3 text-xs text-neutral-100">
                    {children}
                  </pre>
                ),
                table: ({ children }) => (
                  <div className="my-3 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">{children}</table>
                  </div>
                ),
                thead: ({ children }) => <thead className="bg-neutral-100">{children}</thead>,
                th: ({ children }) => (
                  <th className="border border-neutral-300 px-3 py-2 font-semibold">{children}</th>
                ),
                td: ({ children }) => (
                  <td className="border border-neutral-300 px-3 py-2 align-top">{children}</td>
                ),
                blockquote: ({ children }) => (
                  <blockquote className="mb-2 border-l-2 border-neutral-300 pl-3 text-neutral-700">{children}</blockquote>
                ),
                a: ({ children, href }) => (
                  <a
                    href={href}
                    className={
                      href?.startsWith("#page-")
                        ? "inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700 no-underline hover:bg-neutral-200"
                        : "text-neutral-900 underline"
                    }
                    target={href?.startsWith("#page-") ? undefined : "_blank"}
                    rel={href?.startsWith("#page-") ? undefined : "noreferrer"}
                  >
                    {children}
                  </a>
                ),
                code: ({ children, className }) =>
                  className ? (
                    <code className={`${className} block whitespace-pre text-xs text-neutral-100`}>
                      {children}
                    </code>
                  ) : (
                    <code className="rounded bg-neutral-200 px-1 py-0.5 font-mono text-xs">{children}</code>
                  ),
              }}
            >
              {formatCitationMarkers(message.content, message.citedSourcePages, message.citedPages)}
            </ReactMarkdown>
          </div>
        )}
        {message.isStreaming && <span className="ml-1 inline-block animate-pulse text-neutral-900">▍</span>}
        {message.citedPages.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.citedPages.map((page) => (
              <span
                key={page}
                className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700"
              >
                page {page}
              </span>
            ))}
          </div>
        )}
        </div>
        {!isUser && message.content && !message.isStreaming && (
          <button
            type="button"
            onClick={onCopy}
            className="mt-1.5 ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-neutral-400 opacity-0 transition hover:bg-neutral-100 hover:text-neutral-600 active:bg-neutral-200 active:text-neutral-900 group-hover:opacity-100 focus:opacity-100"
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        )}
      </div>
    </div>
  );
}
