"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  GraduationCap,
  Layers3,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import {
  generateFlashcards,
  generateQuiz,
  reviewFlashcard,
  type Flashcard,
  type QuizQuestion,
} from "@/lib/api";

type Mode = "quiz" | "flashcards";

export function StudyPanel({ documentId }: { documentId: string }) {
  const [mode, setMode] = useState<Mode>("quiz");
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [cardIndex, setCardIndex] = useState(0);
  const [showCardBack, setShowCardBack] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createQuiz() {
    setBusy(true);
    setError("");
    setAnswers({});
    try {
      setQuestions(await generateQuiz(documentId, 5));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate quiz");
    } finally {
      setBusy(false);
    }
  }

  async function createFlashcards() {
    setBusy(true);
    setError("");
    setCardIndex(0);
    setShowCardBack(false);
    try {
      setCards(await generateFlashcards(documentId, 10));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not generate flashcards");
    } finally {
      setBusy(false);
    }
  }

  async function reviewCard(quality: number) {
    const card = cards[cardIndex];
    if (!card) return;
    setBusy(true);
    try {
      await reviewFlashcard(card.id, quality);
      setCardIndex((index) => index + 1);
      setShowCardBack(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save review");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-full flex-col bg-[radial-gradient(circle_at_top_right,_rgba(99,102,241,0.08),_transparent_32%)]">
      <div className="mx-auto flex w-full max-w-5xl gap-2 px-4 pt-5 sm:px-8">
        {(["quiz", "flashcards"] as Mode[]).map((item) => (
          <button
            key={item}
            onClick={() => setMode(item)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all ${
              mode === item
                ? "bg-neutral-900 text-white shadow-md"
                : "text-neutral-500 hover:bg-white hover:text-neutral-900"
            }`}
          >
            {item === "quiz" ? <GraduationCap className="size-4" /> : <Layers3 className="size-4" />}
            {item === "quiz" ? "Quiz" : "Flashcards"}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        {error && (
          <p role="alert" className="animate-enter-up mx-auto mb-5 max-w-4xl rounded-xl border border-red-100 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {mode === "quiz" && (
          <div className="mx-auto max-w-4xl space-y-5">
            <div className="animate-enter-up flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Practice</p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight text-neutral-900">Quiz</h2>
              </div>
              <button
                onClick={createQuiz}
                disabled={busy}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-md active:translate-y-0 disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? <RefreshCw className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {busy ? "Generating…" : questions.length ? "New quiz" : "Generate quiz"}
              </button>
            </div>
            {questions.map((question, questionIndex) => (
              <section
                key={`${questionIndex}-${question.question}`}
                className="animate-enter-up rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-sm"
                style={{ animationDelay: `${questionIndex * 55}ms` }}
              >
                <div className="mb-4 flex gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-xs font-semibold text-indigo-700">
                    {questionIndex + 1}
                  </span>
                  <p className="pt-0.5 text-sm font-semibold leading-6 text-neutral-900">{question.question}</p>
                </div>
                <div className="grid gap-2">
                  {question.choices.map((choice, choiceIndex) => {
                    const selected = answers[questionIndex] === choiceIndex;
                    const revealed = answers[questionIndex] !== undefined;
                    const correct = question.correct_index === choiceIndex;
                    return (
                      <button
                        key={choiceIndex}
                        onClick={() =>
                          setAnswers((current) => ({ ...current, [questionIndex]: choiceIndex }))
                        }
                        disabled={revealed}
                        className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition-all ${
                          revealed && correct
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                            : revealed && selected
                              ? "border-red-300 bg-red-50 text-red-800"
                              : selected
                                ? "border-indigo-400 bg-indigo-50"
                                : "border-neutral-200 hover:border-indigo-200 hover:bg-indigo-50/40 hover:translate-x-1"
                        }`}
                      >
                        <span>{choice}</span>
                        {revealed && correct && <Check className="size-4 shrink-0" />}
                        {revealed && selected && !correct && <X className="size-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
            {!questions.length && (
              <div className="animate-enter-up mx-auto mt-16 max-w-md text-center">
                <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <GraduationCap className="size-7" />
                </div>
                <h3 className="mt-4 font-semibold text-neutral-900">Ready to practice?</h3>
                <p className="mt-2 text-sm leading-6 text-neutral-500">Generate a focused quiz from this document.</p>
              </div>
            )}
          </div>
        )}

        {mode === "flashcards" && (
          <div className="mx-auto max-w-4xl space-y-5">
            <div className="animate-enter-up flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Study</p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight text-neutral-900">Flashcards</h2>
              </div>
              <button
                onClick={createFlashcards}
                disabled={busy}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-indigo-700 hover:shadow-md active:translate-y-0 disabled:cursor-wait disabled:opacity-60"
              >
                {busy ? <RefreshCw className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {busy ? "Generating…" : cards.length ? "New cards" : "Generate cards"}
              </button>
            </div>

            {cards.length > 0 && cardIndex < cards.length && (
              <div className="animate-card-enter mx-auto max-w-xl">
                <div className="mb-3 flex items-center justify-between text-xs text-neutral-400">
                  <span>Card {cardIndex + 1} of {cards.length}</span>
                  <span>{Math.round(((cardIndex) / cards.length) * 100)}% complete</span>
                </div>
                <div className="mb-5 h-1.5 overflow-hidden rounded-full bg-neutral-100">
                  <div
                    className="h-full rounded-full bg-indigo-500 transition-all duration-500"
                    style={{ width: `${((cardIndex + 1) / cards.length) * 100}%` }}
                  />
                </div>
                <button
                  onClick={() => setShowCardBack((shown) => !shown)}
                  className="flashcard-preserve-3d flex min-h-72 w-full flex-col items-center justify-center rounded-[28px] border border-neutral-200 bg-white p-8 text-center shadow-[0_18px_50px_rgba(15,23,42,0.10)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_60px_rgba(15,23,42,0.14)]"
                >
                  <span className="mb-5 rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-500">
                    {showCardBack ? "Answer" : "Question"} · {cardIndex + 1}/{cards.length}
                  </span>
                  <span className="max-w-lg text-xl font-medium leading-8 text-neutral-900">
                    {showCardBack ? cards[cardIndex].back : cards[cardIndex].front}
                  </span>
                  <span className="mt-8 flex items-center gap-1.5 text-xs text-neutral-400">
                    <RotateCcw className="size-3.5" />
                    Tap to {showCardBack ? "see question" : "reveal answer"}
                  </span>
                </button>
                {showCardBack && (
                  <div className="animate-enter-up mt-4 grid grid-cols-3 gap-2">
                    {[
                      { quality: 1, label: "Again", style: "border-red-200 text-red-700 hover:bg-red-50" },
                      { quality: 3, label: "Good", style: "border-amber-200 text-amber-700 hover:bg-amber-50" },
                      { quality: 5, label: "Easy", style: "border-emerald-200 text-emerald-700 hover:bg-emerald-50" },
                    ].map((item) => (
                      <button
                        key={item.quality}
                        onClick={() => reviewCard(item.quality)}
                        disabled={busy}
                        className={`rounded-xl border bg-white px-2 py-3 text-sm font-medium transition hover:-translate-y-0.5 active:translate-y-0 ${item.style}`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {cards.length > 0 && cardIndex >= cards.length && (
              <div className="animate-enter-up mx-auto mt-16 max-w-sm text-center">
                <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                  <Check className="size-7" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-neutral-900">Review complete</h3>
                <p className="mt-2 text-sm text-neutral-500">Great work. Generate another set whenever you're ready.</p>
                <button
                  onClick={createFlashcards}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white"
                >
                  Study again <ArrowRight className="size-4" />
                </button>
              </div>
            )}
            {!cards.length && (
              <div className="animate-enter-up mx-auto mt-16 max-w-md text-center">
                <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <Layers3 className="size-7" />
                </div>
                <h3 className="mt-4 font-semibold text-neutral-900">Build your study set</h3>
                <p className="mt-2 text-sm leading-6 text-neutral-500">Generate flashcards from the key ideas in this document.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
