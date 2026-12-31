"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";

import type { Schemas } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/errors";
import { byFreeFirst, filterModels, LONG_LIST, modelKey, parseModelKey } from "@/lib/models";
import { reach } from "@/lib/reach";

import { Alert } from "./Alert";
import { Button } from "./Button";
import { LeaveGuard, useUnsavedForm } from "./LeaveGuard";
import { ModelFilter, useModelPriceLabel } from "./ModelFilter";
import { Select } from "./Select";
import { TextArea } from "./TextArea";

type Values = Schemas["Values"];
type Task = keyof Schemas["TaskModels"];
type Counted = Schemas["Limits"]["counted_tasks"][number];
type Choice = Schemas["ModelChoice"];
type Source = Schemas["ModelSource"];

const TASKS: Task[] = ["tutor", "feedback", "review", "questions"];
const COUNTED: Counted[] = ["tutor", "feedback", "review"];
const PERIODS: Schemas["Limits"]["period"][] = ["day", "week", "course"];
const EFFORTS = ["", "low", "medium", "high", "xhigh", "max"] as const;

const FIELD =
  "min-h-11 w-full rounded-lg border border-border-strong bg-surface-raised px-4 text-base text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-fg-muted";
const GROUP = "flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-4 sm:p-6";

export type SaveAISettings = { ok: true } | { ok: false; code: string };
export type TestAISettings = { ok: true; result: Schemas["AITestResult"] } | { ok: false; code: string };
const MODEL_ERRORS = ["provider_unavailable", "provider_unreachable", "model_unavailable", "temperature_not_supported", "credential_unavailable"];
const INSTRUCTION_CHARS = 2000;

type Props = { sources: Source[] } & (
  | {
      mode: "study";
      server: Schemas["StudyValues"];
      own: Schemas["StudyOverrides"];
      save: (body: Schemas["StudyOverrides"]) => Promise<SaveAISettings>;
    }
  | {
      mode: "course";
      inherited: Values;
      own: Schemas["CourseOverrides"];
      ceiling: Schemas["Ceiling"];
      save: (body: Schemas["CourseOverrides"]) => Promise<SaveAISettings>;
      /** Tries a message with the settings as they are in the form, saved or not. */
      test: (body: Schemas["AITestRequest"]) => Promise<TestAISettings>;
    }
);

/** Each source's models as options: name, size, price or "Free" (spec 026), and source; free first. */
function modelOptions(sources: Source[], t: ReturnType<typeof useTranslations<"common.ai">>, priceLabel: (model: Schemas["ModelInfo"]) => string | null) {
  const sourceLabel = (source: Source) => (source.scope === "server" ? source.label : t(`models.scope.${source.scope}`, { label: source.label }));
  return sources.flatMap((source) =>
    byFreeFirst(source.models).map((m) => ({
      value: modelKey({ provider: source.provider, model: m.id, credential_id: source.credential_id }),
      id: m.id,
      label: [m.label ?? m.id, m.parameter_size, priceLabel(m), sourceLabel(source)].filter(Boolean).join(" · ")
    }))
  );
}

/** A whole number from the form, or null when the field is empty. */
function number(data: FormData, name: string): number | null {
  const value = String(data.get(name) ?? "").trim();
  return value === "" ? null : Number(value);
}

/**
 * The AI settings (backend specs/019): the study's for the admin, a course's for its teacher.
 * Each group follows the inherited values (the server's, or the study's) until "Personalizar";
 * models are chosen per task. Numbers are uncontrolled and read from the form when saving.
 */
export function AISettingsForm(props: Props) {
  const t = useTranslations("common.ai");
  const tAll = useTranslations();
  const format = useFormatter();
  const priceLabel = useModelPriceLabel();
  const router = useRouter();
  const ids = useId();
  const base: Values = props.mode === "study" ? props.server : props.inherited;
  const { own } = props;
  const [custom, setCustom] = useState({
    limits: Boolean(own.limits),
    instructions: Boolean(own.instructions),
    retrieval: Boolean(own.retrieval),
    ceiling: props.mode === "study" && Boolean(props.own.ceiling)
  });
  const [limited, setLimited] = useState((own.limits ?? base.limits).messages !== null);
  const ceilingBase = props.mode === "study" ? (props.own.ceiling ?? props.server.ceiling) : props.ceiling;
  const [ceilingLimited, setCeilingLimited] = useState(ceilingBase.messages !== null);
  const [models, setModels] = useState<Record<Task, string>>(
    () => Object.fromEntries(TASKS.map((task) => [task, own.models[task] ? modelKey(own.models[task]!) : ""])) as Record<Task, string>
  );
  const [outcome, setOutcome] = useState<{ kind: "saved" | "invalid" | "failed" | "code"; code?: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const inheritLabel = props.mode === "study" ? t("server") : t("study");

  const offered = modelOptions(props.sources, t, priceLabel);
  // OpenRouter lists hundreds of models: one filter narrows every task's list (spec 026 FR-006).
  const [query, setQuery] = useState("");
  const filtering = offered.length > LONG_LIST;
  const matching = new Set(filterModels(offered, query));
  // A saved model the source no longer lists (or that does not answer) stays selectable.
  const saved = TASKS.flatMap((task) => (own.models[task] ? [own.models[task]!] : []))
    .filter((choice) => !offered.some((o) => o.value === modelKey(choice)))
    .map((choice) => ({ value: modelKey(choice), label: `${choice.model} · ${choice.provider}` }));
  // Effort is Anthropic's; the backend applies it to no other model (spec 026 FR-003).
  const anthropicKey = (key: string) => key.startsWith("anthropic::");
  const unreachable = props.sources.filter((s) => !s.reachable);

  const taskName = (task: Task) => t(`task.${task}`);
  const limitsSentence = (limits: Schemas["Limits"]) =>
    t("limits.summary", {
      messages: limits.messages === null ? "none" : String(limits.messages),
      period: limits.period,
      tasks: limits.counted_tasks.length ? format.list(limits.counted_tasks.map(taskName)) : t("limits.noTasks")
    });

  function choiceOf(data: FormData, task: Task): Choice | null {
    const key = models[task];
    if (!key) return null;
    const { provider, credential_id, model } = parseModelKey(key);
    const effort = String(data.get(`${task}.effort`) ?? "");
    return {
      provider,
      credential_id,
      model,
      temperature: provider === "anthropic" ? null : number(data, `${task}.temperature`),
      effort: effort ? (effort as Choice["effort"]) : null,
      max_tokens: number(data, `${task}.max_tokens`)
    };
  }

  const formRef = useRef<HTMLFormElement>(null);
  const unsaved = useUnsavedForm(formRef, "test.");
  const [lengths, setLengths] = useState<Record<Task, number>>(
    () => Object.fromEntries(TASKS.map((task) => [task, (own.instructions ?? base.instructions)[task]?.length ?? 0])) as Record<Task, number>
  );
  const [testTask, setTestTask] = useState<"tutor" | "feedback">("tutor");
  const [tested, setTested] = useState<TestAISettings | null>(null);
  const [testing, startTest] = useTransition();

  /** The form as the API's settings: what is customised, null for what is inherited. */
  function bodyFrom(data: FormData): Schemas["CourseOverrides"] {
    return {
      models: Object.fromEntries(TASKS.map((task) => [task, choiceOf(data, task)])) as Schemas["TaskModels"],
      limits: custom.limits
        ? {
            messages: limited ? number(data, "limits.messages") : null,
            period: String(data.get("limits.period")) as Schemas["Limits"]["period"],
            counted_tasks: COUNTED.filter((task) => data.get(`limits.counted.${task}`) !== null)
          }
        : null,
      retrieval: custom.retrieval
        ? {
            top_k: number(data, "retrieval.top_k") ?? 0,
            min_similarity: (number(data, "retrieval.min_similarity") ?? -1) / 100,
            min_similarity_exercises: (number(data, "retrieval.min_similarity_exercises") ?? -1) / 100,
            history_messages: number(data, "retrieval.history_messages") ?? -1
          }
        : null,
      instructions: custom.instructions
        ? (Object.fromEntries(TASKS.map((task) => [task, String(data.get(`instructions.${task}`) ?? "").trim() || null])) as Schemas["Instructions"])
        : null
    };
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = bodyFrom(data);
    // An emptied limit is a mistake to fix, not "no limit": that has its own choice.
    const emptyLimit = custom.limits && limited && body.limits?.messages === null;
    const emptyCeiling = custom.ceiling && ceilingLimited && number(data, "ceiling.messages") === null;
    if (emptyLimit || emptyCeiling) return setOutcome({ kind: "invalid" });
    startTransition(async () => {
      const result = await reach<SaveAISettings>(
        props.mode === "study"
          ? props.save({
              ...body,
              ceiling: custom.ceiling ? { messages: ceilingLimited ? number(data, "ceiling.messages") : null } : null,
              allow_teacher_keys: data.get("allow_teacher_keys") !== null
            })
          : props.save(body)
      );
      if (result.ok) {
        unsaved.markSaved(data);
        setOutcome({ kind: "saved" });
        router.refresh();
      } else if (result.code === "validation_error") setOutcome({ kind: "invalid" });
      else if (MODEL_ERRORS.includes(result.code)) {
        setOutcome({ kind: "code", code: result.code });
      } else setOutcome({ kind: "failed" });
    });
  }

  function runTest() {
    if (props.mode !== "course" || !formRef.current) return;
    const data = new FormData(formRef.current);
    const text = (name: string) => String(data.get(name) ?? "").trim() || null;
    const test = props.test;
    startTest(async () => {
      setTested(
        await reach(
          test({
            task: testTask,
            settings: bodyFrom(data),
            message: testTask === "tutor" ? text("test.message") : null,
            problem_statement: testTask === "feedback" ? text("test.problem") : null,
            worked_answer: testTask === "feedback" ? text("test.answer") : null
          })
        )
      );
    });
  }

  function sourceRadios(group: "limits" | "retrieval" | "ceiling" | "instructions") {
    return (
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {([false, true] as const).map((value) => (
          <label key={String(value)} className="inline-flex min-h-11 items-center gap-2 text-fg">
            <input
              type="radio"
              name={`${group}.source`}
              checked={custom[group] === value}
              onChange={() => setCustom((c) => ({ ...c, [group]: value }))}
              className="size-6 accent-primary-600"
            />
            <span>{value ? t("custom") : inheritLabel}</span>
          </label>
        ))}
      </div>
    );
  }

  function numberField(name: string, label: string, value: number, min: number, max: number, disabled = false) {
    const id = `${ids}-${name}`;
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-fg">
          {label}
        </label>
        <input id={id} name={name} type="number" inputMode="numeric" min={min} max={max} defaultValue={String(value)} disabled={disabled} className={FIELD} />
      </div>
    );
  }

  const limits = own.limits ?? base.limits;
  const retrieval = own.retrieval ?? base.retrieval;

  return (
    <form ref={formRef} onSubmit={submit} onChange={() => setOutcome(null)} noValidate className="flex max-w-3xl flex-col gap-6">
      <fieldset className={GROUP}>
        <legend className="px-1 text-lg font-semibold text-fg">{t("limits.legend")}</legend>
        <p className="text-sm text-fg-muted">{t("limits.help")}</p>
        {sourceRadios("limits")}
        {!custom.limits ? (
          <p className="text-fg" data-testid="limits-summary">
            {limitsSentence(base.limits)}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-x-6 gap-y-2" role="radiogroup" aria-label={t("limits.kind")}>
              {([false, true] as const).map((value) => (
                <label key={String(value)} className="inline-flex min-h-11 items-center gap-2 text-fg">
                  <input type="radio" name="limits.kind" checked={limited === value} onChange={() => setLimited(value)} className="size-6 accent-primary-600" />
                  <span>{value ? t("limits.some") : t("limits.none")}</span>
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {numberField("limits.messages", t("limits.messages"), limits.messages ?? 30, 1, 10000, !limited)}
              <div className="flex flex-col gap-2">
                <span id={`${ids}-period`} className="text-sm font-semibold text-fg">
                  {t("limits.period")}
                </span>
                <Select
                  name="limits.period"
                  labelId={`${ids}-period`}
                  defaultValue={limits.period}
                  options={PERIODS.map((p) => ({ value: p, label: t(`period.${p}`) }))}
                />
              </div>
            </div>
            <fieldset className="flex flex-col gap-1">
              <legend className="text-sm font-semibold text-fg">{t("limits.counted")}</legend>
              {COUNTED.map((task) => (
                <label key={task} className="inline-flex min-h-11 items-center gap-2 text-fg">
                  <input type="checkbox" name={`limits.counted.${task}`} defaultChecked={limits.counted_tasks.includes(task)} className="size-5 accent-primary-600" />
                  <span>{taskName(task)}</span>
                </label>
              ))}
            </fieldset>
          </div>
        )}
        {props.mode === "course" && props.ceiling.messages !== null && (
          <p className="text-sm text-fg-muted">{t("limits.ceilingNote", { count: props.ceiling.messages })}</p>
        )}
      </fieldset>

      {props.mode === "study" && (
        <fieldset className={GROUP}>
          <legend className="px-1 text-lg font-semibold text-fg">{t("ceiling.legend")}</legend>
          <p className="text-sm text-fg-muted">{t("ceiling.help")}</p>
          {sourceRadios("ceiling")}
          {!custom.ceiling ? (
            <p className="text-fg">
              {props.server.ceiling.messages === null ? t("ceiling.none") : t("ceiling.summary", { count: props.server.ceiling.messages })}
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap gap-x-6 gap-y-2" role="radiogroup" aria-label={t("ceiling.legend")}>
                {([false, true] as const).map((value) => (
                  <label key={String(value)} className="inline-flex min-h-11 items-center gap-2 text-fg">
                    <input
                      type="radio"
                      name="ceiling.kind"
                      checked={ceilingLimited === value}
                      onChange={() => setCeilingLimited(value)}
                      className="size-6 accent-primary-600"
                    />
                    <span>{value ? t("ceiling.some") : t("ceiling.noCeiling")}</span>
                  </label>
                ))}
              </div>
              {numberField("ceiling.messages", t("ceiling.messages"), ceilingBase.messages ?? 30, 1, 10000, !ceilingLimited)}
            </div>
          )}
        </fieldset>
      )}

      {props.mode === "study" && (
        <fieldset className={GROUP}>
          <legend className="px-1 text-lg font-semibold text-fg">{t("teacherKeys.legend")}</legend>
          <label className="inline-flex min-h-11 items-start gap-2 text-fg">
            <input type="checkbox" name="allow_teacher_keys" defaultChecked={props.own.allow_teacher_keys ?? false} className="mt-1 size-5 accent-primary-600" />
            <span>{t("teacherKeys.allow")}</span>
          </label>
          <p className="text-sm text-fg-muted">{t("teacherKeys.help")}</p>
        </fieldset>
      )}

      <fieldset className={GROUP}>
        <legend className="px-1 text-lg font-semibold text-fg">{t("models.legend")}</legend>
        <p className="text-sm text-fg-muted">{t("models.help")}</p>
        {unreachable.map((source) => (
          <Alert key={source.provider} tone="info">
            {t("models.unreachable", { source: source.label })}
          </Alert>
        ))}
        {filtering && <ModelFilter query={query} onQueryChange={setQuery} matching={matching.size} />}
        {TASKS.map((task) => {
          const inherited = base.models[task];
          const selected = models[task];
          const anthropic = anthropicKey(selected);
          const choice = own.models[task];
          const labelId = `${ids}-${task}-model`;
          return (
            <div key={task} className="flex flex-col gap-2 border-t border-border pt-4 first-of-type:border-t-0 first-of-type:pt-0" data-testid={`model-${task}`}>
              <span id={labelId} className="font-semibold text-fg">
                {taskName(task)}
              </span>
              <Select
                name={`${task}.model`}
                labelId={labelId}
                value={selected}
                onValueChange={(value) => setModels((m) => ({ ...m, [task]: value }))}
                options={[
                  { value: "", label: t("models.inherit", { source: inheritLabel, model: inherited.model }) },
                  ...offered.filter((o) => o.value === selected || matching.has(o)),
                  ...saved
                ]}
              />
              <details className="group" key={selected}>
                <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-primary-700 underline-offset-4 hover:underline">
                  {t("models.advanced")}
                </summary>
                {!selected ? (
                  <p className="text-sm text-fg-muted">{t("models.advancedInherit")}</p>
                ) : (
                  <div className="grid gap-4 pt-2 sm:grid-cols-3">
                    {!anthropic && (
                      <div className="flex flex-col gap-2">
                        <label htmlFor={`${ids}-${task}-temperature`} className="text-sm font-semibold text-fg">
                          {t("models.temperature")}
                        </label>
                        <input
                          id={`${ids}-${task}-temperature`}
                          name={`${task}.temperature`}
                          type="number"
                          inputMode="decimal"
                          step="0.1"
                          min={0}
                          max={2}
                          placeholder={t("models.default")}
                          defaultValue={choice?.temperature ?? ""}
                          aria-describedby={`${ids}-${task}-temperature-help`}
                          className={FIELD}
                        />
                        <p id={`${ids}-${task}-temperature-help`} className="text-xs text-fg-muted">
                          {t("models.temperatureHelp")}
                        </p>
                      </div>
                    )}
                    {anthropic && (
                      <div className="flex flex-col gap-2">
                        <span id={`${ids}-${task}-effort`} className="text-sm font-semibold text-fg">
                          {t("models.effort")}
                        </span>
                        <Select
                          name={`${task}.effort`}
                          labelId={`${ids}-${task}-effort`}
                          defaultValue={choice?.effort ?? ""}
                          options={EFFORTS.map((e) => ({ value: e, label: e ? t(`effort.${e}`) : t("models.default") }))}
                        />
                        <p className="text-xs text-fg-muted">{t("models.effortHelp")}</p>
                      </div>
                    )}
                    <div className="flex flex-col gap-2">
                      <label htmlFor={`${ids}-${task}-max_tokens`} className="text-sm font-semibold text-fg">
                        {t("models.maxTokens")}
                      </label>
                      <input
                        id={`${ids}-${task}-max_tokens`}
                        name={`${task}.max_tokens`}
                        type="number"
                        inputMode="numeric"
                        min={64}
                        max={32000}
                        placeholder={t("models.default")}
                        defaultValue={choice?.max_tokens ?? ""}
                        className={FIELD}
                      />
                      <p className="text-xs text-fg-muted">{t("models.maxTokensHelp")}</p>
                    </div>
                  </div>
                )}
              </details>
            </div>
          );
        })}
      </fieldset>

      <fieldset className={GROUP}>
        <legend className="px-1 text-lg font-semibold text-fg">{t("retrieval.legend")}</legend>
        <p className="text-sm text-fg-muted">{t("retrieval.help")}</p>
        {sourceRadios("retrieval")}
        {/* Remounted when the source changes, so the fields show the right values. */}
        <div key={String(custom.retrieval)} className="grid gap-4 sm:grid-cols-2">
          {numberField("retrieval.top_k", t("retrieval.topK"), (custom.retrieval ? retrieval : base.retrieval).top_k, 1, 10, !custom.retrieval)}
          {numberField(
            "retrieval.history_messages",
            t("retrieval.history"),
            (custom.retrieval ? retrieval : base.retrieval).history_messages,
            0,
            20,
            !custom.retrieval
          )}
          {numberField(
            "retrieval.min_similarity",
            t("retrieval.minSimilarity"),
            Math.round((custom.retrieval ? retrieval : base.retrieval).min_similarity * 100),
            0,
            100,
            !custom.retrieval
          )}
          {numberField(
            "retrieval.min_similarity_exercises",
            t("retrieval.minSimilarityExercises"),
            Math.round((custom.retrieval ? retrieval : base.retrieval).min_similarity_exercises * 100),
            0,
            100,
            !custom.retrieval
          )}
        </div>
      </fieldset>

      <fieldset className={GROUP}>
        <legend className="px-1 text-lg font-semibold text-fg">{t("instructions.legend")}</legend>
        <p className="text-sm text-fg-muted">{t("instructions.help")}</p>
        {sourceRadios("instructions")}
        {/* Remounted when the source changes, so the fields show the right values. */}
        <div key={String(custom.instructions)} className="flex flex-col gap-4">
          {TASKS.map((task) => {
            const shown = (custom.instructions ? (own.instructions ?? base.instructions) : base.instructions)[task] ?? "";
            if (!custom.instructions) {
              return (
                <div key={task}>
                  <p className="text-sm font-semibold text-fg">{taskName(task)}</p>
                  <p className="text-fg whitespace-pre-line">{shown || t("instructions.none")}</p>
                </div>
              );
            }
            return (
              <div key={task} className="flex flex-col gap-1">
                <TextArea
                  name={`instructions.${task}`}
                  label={taskName(task)}
                  defaultValue={shown}
                  rows={3}
                  maxLength={INSTRUCTION_CHARS}
                  placeholder={t(`instructions.example.${task}`)}
                  onInput={(event) => {
                    const length = event.currentTarget.value.length;
                    setLengths((current) => ({ ...current, [task]: length }));
                  }}
                />
                <p className="self-end text-xs text-fg-muted tabular-nums" aria-live="polite">
                  {t("instructions.count", { count: lengths[task], max: INSTRUCTION_CHARS })}
                </p>
              </div>
            );
          })}
        </div>
        <p className="text-sm text-fg-muted">{t("instructions.rules")}</p>
      </fieldset>

      {outcome?.kind === "invalid" && <Alert tone="danger">{t("invalid")}</Alert>}
      {outcome?.kind === "code" && <Alert tone="danger">{tAll(errorMessageKey(outcome.code!))}</Alert>}
      {outcome?.kind === "failed" && <Alert tone="danger">{t("failed")}</Alert>}
      <div className="flex flex-col-reverse items-start gap-4 sm:flex-row sm:items-center sm:justify-end">
        <p role="status" className="text-sm text-success-800">
          {outcome?.kind === "saved" ? t("saved") : ""}
        </p>
        <Button type="submit" pending={pending} pendingLabel={t("saving")} className="w-full sm:w-auto">
          {t("save")}
        </Button>
      </div>

      {props.mode === "course" && (
        <section aria-labelledby={`${ids}-test`} className={GROUP}>
          <h2 id={`${ids}-test`} className="text-lg font-semibold text-fg">
            {t("test.title")}
          </h2>
          <p className="text-sm text-fg-muted">{t("test.help")}</p>
          <div className="flex flex-col gap-2 sm:w-72">
            <span id={`${ids}-test-task`} className="text-sm font-semibold text-fg">
              {t("test.task")}
            </span>
            <Select
              labelId={`${ids}-test-task`}
              value={testTask}
              onValueChange={(value) => setTestTask(value as "tutor" | "feedback")}
              options={(["tutor", "feedback"] as const).map((task) => ({ value: task, label: taskName(task) }))}
            />
          </div>
          {testTask === "tutor" ? (
            <TextArea name="test.message" label={t("test.message")} rows={2} maxLength={4000} />
          ) : (
            <>
              <TextArea name="test.problem" label={t("test.problem")} rows={2} maxLength={2000} />
              <TextArea name="test.answer" label={t("test.answer")} rows={3} maxLength={4000} />
            </>
          )}
          <div>
            <Button type="button" variant="secondary" icon="send" pending={testing} pendingLabel={t("test.running")} onClick={runTest}>
              {t("test.run")}
            </Button>
          </div>
          <div aria-live="polite">
            {tested && !tested.ok && (
              <Alert tone="danger">{tested.code === "validation_error" ? t("test.missing") : tAll(errorMessageKey(tested.code))}</Alert>
            )}
            {tested?.ok && (
              <div className="flex flex-col gap-2 rounded-lg border border-border p-4" data-testid="test-result">
                <p className="text-sm font-semibold text-fg-muted">{t(`test.kind.${tested.result.kind}`)}</p>
                <p className="whitespace-pre-line text-fg">{tested.result.text}</p>
                <p className="text-sm text-fg-muted tabular-nums">
                  {t("test.meta", {
                    model: tested.result.model ?? t("test.noModel"),
                    seconds: format.number(tested.result.latency_ms / 1000, { maximumFractionDigits: 1 }),
                    tokens: tested.result.input_tokens + tested.result.output_tokens,
                    cost: format.number(tested.result.estimated_cost_usd, { style: "currency", currency: "USD", maximumFractionDigits: 4 })
                  })}
                </p>
              </div>
            )}
          </div>
        </section>
      )}
      <LeaveGuard isDirty={unsaved.isDirty} />
    </form>
  );
}
