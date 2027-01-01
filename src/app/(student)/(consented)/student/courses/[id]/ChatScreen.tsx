"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import { AdaptationNote } from "@/components/AdaptationNote";
import { Alert } from "@/components/Alert";
import { AllowanceLine, LimitReachedBanner } from "@/components/AllowanceNotice";
import { Button } from "@/components/Button";
import { CitationNotes } from "@/components/CitationNotes";
import { Icon } from "@/components/Icon";
import { MathText } from "@/components/MathText";
import { StatusPoller } from "@/components/StatusPoller";
import { reachedAllowance } from "@/lib/allowance";
import type { Schemas } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/errors";
import { SLOW_MS, isUnanswered } from "@/lib/chat";
import { routes } from "@/lib/routes";
import { UNREACHABLE, orUnreachable } from "@/lib/unreachable";

import { DisclosureGate } from "./DisclosureGate";
import { type ChatResult, retryAction, sendAction } from "./actions";

type Message = Schemas["StudentMessage"];

const POLICY_HELP = {
  direct: "policy.directHelp",
  hints_first: "policy.hintsFirstHelp",
  hints_only: "policy.hintsOnlyHelp"
} as const;
const LEVEL = { basic: "level.basic", intermediate: "level.intermediate", advanced: "level.advanced" } as const;
const POLL_MS = 5000;
const SLOW_POLL_MS = 15_000;
const TONE = { friendly: "tone.friendly", neutral: "tone.neutral", formal: "tone.formal" } as const;

const DIALOG =
  "m-auto w-full max-w-md rounded-xl border border-border bg-surface-raised p-0 text-fg shadow-lg backdrop:bg-neutral-900/50";
const AI_TAG = "rounded-sm border border-info-300 px-1 text-xs font-bold text-info-800 no-underline";

/** The list opens at its last message and follows each new one. */
function useLastMessageInView(count: number, lastId: string | undefined) {
  const list = useRef<HTMLOListElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    // The first item is the tutor's welcome.
    const item = count > 0 ? list.current?.children[count] : undefined;
    const smooth = opened.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    opened.current = true;
    item?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
  }, [count, lastId]);
  return list;
}

/**
 * The course chat (#8, #10; 001 US1, US5): AI disclosure on first use, answers with citations,
 * hints, "not covered", failures with retry, the course's allowance and the tutor's settings.
 */
export function ChatScreen({
  courseId,
  conversationId: initialConversationId,
  acknowledged: initiallyAcknowledged,
  settings,
  initialAllowance,
  initialMessages,
  waitedMs,
  errorTypeNames
}: {
  courseId: string;
  conversationId: string | null;
  acknowledged: boolean;
  settings: Schemas["StudentTutorSettings"];
  initialAllowance: Schemas["Allowance"];
  /** Error type names by code, for the adaptation sentence (014 US1). */
  errorTypeNames: Record<string, string>;
  initialMessages: Message[];
  /** How long the last question has waited for its answer when the page was loaded. */
  waitedMs: number;
}) {
  const t = useTranslations("student");
  const tAll = useTranslations();
  const tSettings = useTranslations("teacher.tutorSettings");
  const format = useFormatter();
  const router = useRouter();
  const ids = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const infoDialog = useRef<HTMLDialogElement>(null);

  const [acknowledged, setAcknowledged] = useState(initiallyAcknowledged);
  const [conversationId, setConversationId] = useState(initialConversationId);
  const [messages, setMessages] = useState<Message[]>(initialMessages);
  const [allowance, setAllowance] = useState(initialAllowance);
  // Uncontrolled on purpose: text typed before hydration (slow phones) must not be wiped.
  const [hasDraft, setHasDraft] = useState(false);
  // What the composer starts with if it is mounted again, after accepting the notice.
  const [draft, setDraft] = useState("");
  useEffect(() => setHasDraft(Boolean(input.current?.value.trim())), []);
  const [error, setError] = useState<string | null>(null);
  const [answered, setAnswered] = useState(false);
  const [pending, startTransition] = useTransition();

  const guided = settings.solution_policy !== "direct";
  const reached = allowance.remaining === 0;

  /** Shows the exchange, or marks the message as failed; false when neither applies. */
  function settle(result: ChatResult, messageId: string): boolean {
    if (result.conversationId && result.conversationId !== conversationId) {
      setConversationId(result.conversationId);
      // Keeps the conversation in the address bar without reloading what is on screen.
      window.history.replaceState(null, "", routes.studentConversation(courseId, result.conversationId));
    }
    if ("found" in result) {
      setMessages(result.found);
      if (result.allowance) setAllowance(result.allowance);
      setAnswered(result.found.at(-1)?.author === "tutor");
      return true;
    }
    if (result.ok) {
      const { student_message, tutor_message } = result.exchange;
      setMessages((current) => [
        ...current.filter((m) => m.id !== messageId && m.id !== student_message.id),
        student_message,
        tutor_message
      ]);
      setAllowance(result.exchange.allowance);
      setError(null);
      setAnswered(true);
      return true;
    }
    if (result.code === "tutor_unavailable" && typeof result.details?.message_id === "string") {
      const failedId = result.details.message_id;
      setMessages((current) =>
        current.map((m) => (m.id === messageId || m.id === failedId ? { ...m, id: failedId, status: "failed" } : m))
      );
      return true;
    }
    return false;
  }

  function showProblem(code: string, details: Record<string, unknown>) {
    const reachedNow = reachedAllowance(allowance, code, details);
    if (reachedNow) {
      setAllowance(reachedNow);
    } else if (code === "consent_required") {
      router.push(`/student/consent?next=${encodeURIComponent(routes.studentCourse(courseId))}` as never);
    } else if (code === "disclosure_not_acknowledged") {
      setAcknowledged(false);
    } else {
      setError(code);
    }
  }

  /** Puts a question that was not sent back in the composer, before anything typed since. */
  function giveBack(text: string) {
    const typed = input.current?.value.trim() ?? "";
    const value = typed.startsWith(text) ? typed : [text, typed].filter(Boolean).join("\n\n");
    if (input.current) input.current.value = value;
    setDraft(value);
    setHasDraft(true);
  }

  function start() {
    setAnswered(false);
    setError(null);
  }

  const lost: ChatResult = { ok: false, conversationId, code: UNREACHABLE };
  // The last question whose sending was cut off: it may have arrived, so it is looked for before sending it again.
  const cutOff = useRef<string | null>(null);

  /** `typed`: written in the composer, not one of the guided mode's buttons, which stay on screen. */
  function send(text: string, { requestSolution = false, typed = true } = {}) {
    const clean = text.trim();
    if (!clean || pending || reached) return;
    const optimisticId = `pending-${messages.length}`;
    const lostAfter = cutOff.current === clean ? (messages.findLast((m) => m.author === "student")?.id ?? "") : undefined;
    start();
    setMessages((current) => [
      ...current,
      {
        id: optimisticId,
        author: "student",
        kind: "question",
        status: "sent",
        text: clean,
        hint_number: null,
        request_solution: requestSolution,
        counts_toward_limit: false,
        created_at: new Date().toISOString(),
        citations: [],
        correction: null
      }
    ]);
    if (typed) {
      if (input.current) input.current.value = "";
      setDraft("");
      setHasDraft(false);
    }
    startTransition(async () => {
      const result = await orUnreachable(sendAction(courseId, conversationId, clean, requestSolution, lostAfter), lost);
      cutOff.current = !result.ok && result.code === UNREACHABLE ? clean : null;
      if (settle(result, optimisticId) || result.ok) return;
      setMessages((current) => current.filter((m) => m.id !== optimisticId));
      if (typed) giveBack(clean);
      showProblem(result.code, result.details ?? {});
    });
  }

  function retry(message: Message) {
    if (!conversationId || pending) return;
    start();
    setMessages((current) => current.map((m) => (m.id === message.id ? { ...m, status: "sent" } : m)));
    startTransition(async () => {
      const result = await orUnreachable(retryAction(courseId, conversationId, message.id), lost);
      if (settle(result, message.id) || result.ok) return;
      setMessages((current) => current.map((m) => (m.id === message.id ? { ...m, status: message.status } : m)));
      if (result.code === "not_found") {
        // No longer a failed message for the API: it was answered, or is being answered, elsewhere.
        setStale(true);
        router.refresh();
        return;
      }
      showProblem(result.code, result.details ?? {});
    });
  }

  const last = messages.at(-1);
  const list = useLastMessageInView(messages.length, last?.id);
  const waiting = !pending && isUnanswered(messages);
  const slow = waiting && waitedMs >= SLOW_MS;
  const progress = slow ? t("chat.slow") : pending || waiting ? t("chat.writing") : null;

  // Set when the API knows more about the conversation than this screen.
  const [stale, setStale] = useState(false);
  /** While a question waits, each refresh of the page may bring its answer. */
  function takeRefresh() {
    setLoaded(initialMessages);
    if (!(waiting || stale) || initialMessages.length === 0) return;
    setStale(false);
    setMessages(initialMessages);
    setAllowance(initialAllowance);
    if (initialMessages.at(-1)?.author !== "tutor") return;
    setAnswered(true);
    setError(null);
  }
  const [loaded, setLoaded] = useState(initialMessages);
  if (initialMessages !== loaded) takeRefresh();

  const awaitingHint = !pending && last?.author === "tutor" && last.kind === "hint";

  if (!acknowledged) {
    return <DisclosureGate courseId={courseId} allowance={allowance} onAccepted={() => setAcknowledged(true)} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {guided ? (
          <p className="flex items-center gap-2 text-sm" data-component="GuidedModeIndicator">
            <span className="inline-flex items-center gap-1 rounded-sm border border-primary-300 bg-primary-50 px-2 py-0.5 font-semibold text-primary-800">
              <Icon name="lightbulb" />
              <span>{t("guided.indicator")}</span>
            </span>
            <span className="text-fg-muted">{t(settings.solution_policy === "hints_only" ? "guided.indicatorHintsOnly" : "guided.indicatorBody")}</span>
          </p>
        ) : (
          <span />
        )}
        <Button type="button" variant="ghost" icon="info" onClick={() => infoDialog.current?.showModal()}>
          {t("chat.tutorInfo.open")}
        </Button>
      </div>

      <StatusPoller active={waiting} interval={slow ? SLOW_POLL_MS : POLL_MS} />
      <p role="status" className="sr-only">
        {progress ?? (answered ? t("chat.answerArrived") : "")}
      </p>
      <ol ref={list} aria-label={t("chat.conversation")} className="flex flex-col gap-8">
        <li className="grid gap-x-6 lg:grid-cols-12" data-component="ChatMessage" data-variant="tutor-welcome">
          <div className="min-w-0 rounded-lg bg-surface px-4 py-4 lg:col-span-9">
            <TutorLabel name={t("chat.tutorName")} tag={t("chat.aiTag")} tagLabel={t("chat.aiTagLabel")} />
            <p className="font-serif text-lg text-fg">{guided ? t("guided.welcome") : t("chat.welcome")}</p>
          </div>
        </li>

        {messages.map((message) =>
          message.author === "student" ? (
            <StudentLine key={message.id} message={message} onRetry={() => retry(message)} />
          ) : message.kind === "no_source" ? (
            <li key={message.id} className="grid gap-x-6 lg:grid-cols-12" data-component="ChatMessage" data-variant="tutor-no-source">
              <div className="min-w-0 rounded-lg border border-info-200 bg-info-50 px-4 py-4 lg:col-span-9" data-component="NoSourceNotice">
                <TutorLabel name={t("chat.tutorName")} tag={t("chat.aiTag")} tagLabel={t("chat.aiTagLabel")} />
                <div className="flex gap-4">
                  <Icon name="info" className="mt-1 size-6 shrink-0 text-info-700" />
                  <div className="flex flex-col gap-2">
                    <h3 className="text-lg font-semibold text-fg">{t("chat.noSource.heading")}</h3>
                    <p className="font-serif text-fg">{t("chat.noSource.body")}</p>
                    <p className="text-fg-muted">{t("chat.noSource.teacherTip")}</p>
                    <div className="mt-2">
                      <Button type="button" variant="secondary" icon="refresh-cw" onClick={() => input.current?.focus()}>
                        {t("chat.noSource.rephrase")}
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </li>
          ) : (
            <li
              key={message.id}
              className="grid gap-x-6 lg:grid-cols-12"
              data-component="ChatMessage"
              data-variant={message.kind === "hint" ? "tutor-hint" : "tutor-answer"}
            >
              <div className="min-w-0 rounded-lg bg-surface px-4 py-4 lg:col-span-9">
                <TutorLabel
                  name={t("chat.tutorName")}
                  tag={t("chat.aiTag")}
                  tagLabel={t("chat.aiTagLabel")}
                  corrected={message.correction ? tAll("common.correction.correctedTag") : undefined}
                />
                {message.kind === "hint" && message.hint_number && (
                  <p className="mb-1 text-sm font-semibold text-primary-800">{t("chat.hint", { n: message.hint_number })}</p>
                )}
                <p
                  className={`font-serif text-lg whitespace-pre-line ${message.correction ? "text-fg-muted line-through decoration-teacher-600 decoration-1" : "text-fg"}`}
                >
                  <MathText text={message.text} />
                </p>
                {message.adaptation && (
                  <AdaptationNote
                    adaptation={message.adaptation}
                    typeName={errorTypeNames[message.adaptation.error_type] ?? message.adaptation.error_type}
                    audience="student"
                  />
                )}
              </div>
              <aside className="mt-2 flex flex-col gap-2 lg:col-span-3 lg:mt-0" aria-label={t("chat.sources")}>
                {message.correction && (
                  <div className="flex flex-col gap-1 border-l-2 border-margin bg-surface pl-4" data-component="TeacherCorrection" data-variant="student">
                    <p className="flex items-center gap-2 text-sm font-semibold text-teacher-700">
                      <Icon name="graduation-cap" />
                      <span>{tAll("common.correction.reviewed")}</span>
                    </p>
                    <p className="text-xs text-fg-muted tabular-nums">
                      {tAll("common.correction.date", { date: format.dateTime(new Date(message.correction.reviewed_at), { dateStyle: "long" }) })}
                    </p>
                    <p className="mt-1 font-serif whitespace-pre-line text-fg"><MathText text={message.correction.text} /></p>
                  </div>
                )}
                <CitationNotes citations={message.citations} />
              </aside>
            </li>
          )
        )}

        {progress && (
          <li className="grid lg:grid-cols-12" aria-hidden="true">
            <div className="flex items-center gap-4 rounded-lg bg-surface px-4 py-4 text-fg-muted lg:col-span-9">
              <span className="flex gap-1">
                <span className="size-2 rounded-full bg-neutral-400 motion-safe:animate-bounce" />
                <span className="size-2 rounded-full bg-neutral-400 motion-safe:animate-bounce" />
                <span className="size-2 rounded-full bg-neutral-400 motion-safe:animate-bounce" />
              </span>
              <span>{progress}</span>
            </div>
          </li>
        )}
      </ol>

      {awaitingHint && !reached && (
        <HintActions
          policy={settings.solution_policy}
          onAsk={(text, requestSolution) => send(text, { requestSolution, typed: false })}
          onTry={() => input.current?.focus()}
        />
      )}

      {error && <Alert tone="danger">{tAll(errorMessageKey(error))}</Alert>}

      {reached ? <LimitReachedBanner allowance={allowance} variant="chat" /> : <AllowanceLine allowance={allowance} />}

      <form
        className="flex items-end gap-2 rounded-lg border border-border-strong bg-surface-raised p-2 shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus"
        data-component="ChatComposer"
        onSubmit={(event) => {
          event.preventDefault();
          send(input.current?.value ?? "");
        }}
      >
        <label htmlFor={`${ids}-input`} className="sr-only">
          {t("chat.composer.label")}
        </label>
        <textarea
          ref={input}
          id={`${ids}-input`}
          rows={2}
          maxLength={4000}
          defaultValue={draft}
          disabled={reached}
          placeholder={t("chat.composer.placeholder")}
          onInput={(event) => setHasDraft(Boolean(event.currentTarget.value.trim()))}
          onKeyDown={(event) => {
            // On a touch keyboard Enter starts a new line: there is no Shift+Enter to do it.
            const touch = window.matchMedia("(pointer: coarse)").matches;
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && !touch) {
              event.preventDefault();
              send(event.currentTarget.value);
            }
          }}
          className="min-h-11 flex-1 resize-none bg-transparent px-2 py-2 text-base text-fg placeholder:text-fg-muted focus-visible:outline-none disabled:cursor-not-allowed"
        />
        <button
          type="submit"
          disabled={reached || pending || !hasDraft}
          aria-label={tAll("common.actions.send")}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary-600 text-fg-inverse hover:bg-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-600"
        >
          <Icon name="send" className="size-5 shrink-0" />
        </button>
      </form>
      <p className="flex items-start gap-2 text-sm text-fg-muted" data-component="AIDisclosure" data-variant="persistent">
        <Icon name="info" className="mt-0.5 size-4 shrink-0" />
        <span>{t("chat.aiNotice")}</span>
      </p>

      <dialog ref={infoDialog} aria-labelledby={`${ids}-info`} className={DIALOG}>
        <div className="flex flex-col gap-4 p-6">
          <h2 id={`${ids}-info`} className="text-xl font-semibold text-fg">
            {t("chat.tutorInfo.title")}
          </h2>
          <p className="text-fg-muted">{t("chat.tutorInfo.lead")}</p>
          <dl className="grid gap-2 sm:grid-cols-[auto_1fr] sm:gap-x-6">
            <dt className="text-sm font-semibold text-fg-muted">{t("chat.tutorInfo.levelLabel")}</dt>
            <dd className="text-fg">{tSettings(LEVEL[settings.level])}</dd>
            <dt className="text-sm font-semibold text-fg-muted">{t("chat.tutorInfo.toneLabel")}</dt>
            <dd className="text-fg">{tSettings(TONE[settings.tone])}</dd>
            <dt className="text-sm font-semibold text-fg-muted">{t("chat.tutorInfo.policyLabel")}</dt>
            <dd className="text-fg">{tSettings(POLICY_HELP[settings.solution_policy])}</dd>
          </dl>
          <Button type="button" onClick={() => infoDialog.current?.close()} className="self-end">
            {t("chat.tutorInfo.ok")}
          </Button>
        </div>
      </dialog>
    </div>
  );
}

function TutorLabel({ name, tag, tagLabel, corrected }: { name: string; tag: string; tagLabel: string; corrected?: string }) {
  return (
    <p className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-fg-muted">
      <span>{name}</span>
      <abbr title={tagLabel} className={AI_TAG}>
        {tag}
      </abbr>
      {corrected && (
        <span className="inline-flex items-center gap-1 rounded-sm border border-teacher-300 bg-teacher-50 px-2 py-0.5 text-xs font-semibold text-teacher-800">
          <Icon name="flag" />
          <span>{corrected}</span>
        </span>
      )}
    </p>
  );
}

/** The student's message and, if it failed, why and a way to ask for it again. */
function StudentLine({ message, onRetry }: { message: Message; onRetry: () => void }) {
  const t = useTranslations("student.chat");
  const tActions = useTranslations("common.actions");
  return (
    <li className="grid lg:grid-cols-12" data-component="ChatMessage" data-variant="student">
      <div className="flex flex-col items-end gap-2 lg:col-span-9">
        <p className="sr-only">{t("you")}</p>
        <p className="max-w-md rounded-r-md border-l-4 border-primary-600 bg-surface-raised px-4 py-2 wrap-anywhere whitespace-pre-line text-fg shadow-sm">
          {message.text}
        </p>
        {message.status === "failed" && (
          <div role="alert" className="flex max-w-md flex-col gap-2 rounded-lg border border-danger-200 bg-danger-50 p-4">
            <p className="font-semibold text-danger-700">{t("failed.title")}</p>
            <p className="text-fg">{t("failed.body")}</p>
            <Button type="button" variant="secondary" icon="refresh-cw" onClick={onRetry} className="self-start">
              {tActions("retry")}
            </Button>
          </div>
        )}
      </div>
    </li>
  );
}

/** What the student can do after a hint; the solution only if the teacher allows it (001 US5). */
function HintActions({
  policy,
  onAsk,
  onTry
}: {
  policy: Schemas["StudentTutorSettings"]["solution_policy"];
  onAsk: (text: string, requestSolution: boolean) => void;
  onTry: () => void;
}) {
  const t = useTranslations("student.guided");
  return (
    <div className="flex flex-col gap-2 lg:w-3/4">
      <p className="text-sm text-fg-muted">{t("nextSteps")}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" icon="lightbulb" onClick={() => onAsk(t("anotherHint"), false)}>
          {t("anotherHint")}
        </Button>
        <Button type="button" variant="ghost" onClick={onTry}>
          {t("tryMyself")}
        </Button>
        {policy === "hints_first" && (
          <Button type="button" variant="ghost" onClick={() => onAsk(t("showSolution"), true)}>
            {t("showSolution")}
          </Button>
        )}
      </div>
      {policy === "hints_only" && <p className="text-sm text-fg-muted">{t("hintsOnly")}</p>}
    </div>
  );
}
