"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Bot, Check, Copy, Send, Sparkles } from "lucide-react";
import { getChatHistory, streamChat } from "@/lib/api";
import type { ChatMessage } from "@/types/document";

let idCounter = 0;
const nextId = () => `msg-${++idCounter}-${Date.now()}`;

export function ChatInterface({ documentId }: { documentId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    getChatHistory(documentId)
      .then((history) => {
        if (!active) return;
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
  }, [documentId]);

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
      for await (const event of streamChat(documentId, question)) {
        if (event.type === "content") {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + event.delta } : m)),
          );
          bottomRef.current?.scrollIntoView({ behavior: "smooth" });
        } else if (event.type === "done") {
          updateAssistant({ citedPages: event.cited_pages, provider: event.provider, isStreaming: false });
        } else if (event.type === "error") {
          updateAssistant({ content: `Couldn't get an answer: ${event.message}`, isStreaming: false });
        }
      }
    } catch {
      updateAssistant({ content: "Something went wrong reaching the backend.", isStreaming: false });
    } finally {
      setIsStreaming(false);
    }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.07),_transparent_34%)]">
      <div className="flex-1 overflow-y-auto px-4 py-7 sm:px-8">
        {messages.length === 0 && (
          <div className="mx-auto flex min-h-[70%] max-w-2xl flex-col items-center justify-center text-center">
            <div className="mb-5 flex size-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-200">
              <Sparkles className="size-6" />
            </div>
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900">What would you like to know?</h2>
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
                  className="rounded-xl border border-neutral-200 bg-white px-3 py-3 text-left text-sm text-neutral-700 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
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

      <form onSubmit={handleSubmit} className="px-4 pb-4 pt-3 sm:px-8 sm:pb-5">
        <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-neutral-200 bg-white p-2 shadow-[0_8px_30px_rgba(15,23,42,0.10)] transition focus-within:border-indigo-300 focus-within:ring-4 focus-within:ring-indigo-100">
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
            className="max-h-40 min-h-10 min-w-0 flex-1 resize-none bg-transparent px-3 py-2.5 text-sm leading-5 outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="Send message"
            className="mb-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm transition hover:bg-indigo-700 active:scale-95 disabled:bg-neutral-200 disabled:text-neutral-400"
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
        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm">
          <Bot className="size-4" />
        </div>
      )}
      <div className={isUser ? "max-w-[78%]" : "min-w-0 max-w-[85%] flex-1"}>
        <div
          className={
            isUser
              ? "rounded-[20px] rounded-br-md bg-indigo-600 px-4 py-3 text-sm leading-6 text-white shadow-sm"
              : "rounded-[20px] rounded-tl-md border border-neutral-200/80 bg-white px-5 py-4 text-sm leading-6 text-neutral-800 shadow-sm"
          }
        >
        {isUser ? (
          <p className="whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div className="break-words [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p: ({ children }) => <p className="mb-2 whitespace-pre-wrap last:mb-0">{children}</p>,
                strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
                ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
                ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
                li: ({ children }) => <li className="pl-0.5">{children}</li>,
                h1: ({ children }) => <h1 className="mb-2 mt-3 text-lg font-semibold first:mt-0">{children}</h1>,
                h2: ({ children }) => <h2 className="mb-2 mt-3 text-base font-semibold first:mt-0">{children}</h2>,
                h3: ({ children }) => <h3 className="mb-2 mt-3 text-sm font-semibold first:mt-0">{children}</h3>,
                blockquote: ({ children }) => (
                  <blockquote className="mb-2 border-l-2 border-neutral-300 pl-3 text-neutral-700">{children}</blockquote>
                ),
                a: ({ children, href }) => (
                  <a href={href} className="text-indigo-700 underline" target="_blank" rel="noreferrer">
                    {children}
                  </a>
                ),
                code: ({ children, className }) =>
                  className ? (
                    <code className={`${className} block overflow-x-auto rounded-md bg-neutral-900 p-3 text-xs text-neutral-100`}>
                      {children}
                    </code>
                  ) : (
                    <code className="rounded bg-neutral-200 px-1 py-0.5 font-mono text-xs">{children}</code>
                  ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        )}
        {message.isStreaming && <span className="ml-1 inline-block animate-pulse text-indigo-500">▍</span>}
        {message.citedPages.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {message.citedPages.map((page) => (
              <span
                key={page}
                className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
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
            className="mt-1.5 ml-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-neutral-400 opacity-0 transition hover:bg-neutral-100 hover:text-neutral-600 group-hover:opacity-100 focus:opacity-100"
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        )}
      </div>
    </div>
  );
}
