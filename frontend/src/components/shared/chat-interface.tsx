"use client";

import { useRef, useState } from "react";
import { streamChat } from "@/lib/api";
import { Button } from "@/components/ui/button";
import type { ChatMessage } from "@/types/document";

let idCounter = 0;
const nextId = () => `msg-${++idCounter}-${Date.now()}`;

export function ChatInterface({ documentId }: { documentId: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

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
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-6">
        {messages.length === 0 && (
          <p className="text-sm text-neutral-400">
            Ask something about this document to get started.
          </p>
        )}
        <div className="flex flex-col gap-4">
          {messages.map((m) => (
            <MessageBubble key={m.id} message={m} />
          ))}
        </div>
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 border-t border-neutral-200 p-4">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question about this document…"
          disabled={isStreaming}
          className="flex-1 rounded-md border border-neutral-300 px-3 py-2 text-sm
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600
            disabled:opacity-50"
        />
        <Button type="submit" disabled={isStreaming || !input.trim()}>
          {isStreaming ? "Thinking…" : "Ask"}
        </Button>
      </form>
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={
          isUser
            ? "max-w-[80%] rounded-lg bg-indigo-600 px-4 py-2 text-sm text-white"
            : "max-w-[80%] rounded-lg border border-neutral-200 px-4 py-2 text-sm text-neutral-900"
        }
      >
        <p className="whitespace-pre-wrap">
          {message.content}
          {message.isStreaming && <span className="ml-0.5 animate-pulse">▍</span>}
        </p>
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
    </div>
  );
}
