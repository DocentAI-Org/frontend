"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { Schemas } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/errors";
import { byFreeFirst, filterModels, LONG_LIST } from "@/lib/models";
import { reach } from "@/lib/reach";

import { Alert } from "./Alert";
import { Button } from "./Button";
import { ModelFilter, useModelPriceLabel } from "./ModelFilter";

/**
 * The models of a stored key the admin offers to courses (backend specs/019), free first with
 * their prices; a long list (OpenRouter's) gets a filter (spec 026 US3), and what was ticked and
 * then hidden by it is still saved. With "all", the list only shows what that means.
 */
export function OfferedModelsForm({
  label,
  models,
  offered,
  save
}: {
  label: string;
  models: Schemas["ModelInfo"][];
  offered: string[] | null;
  save: (offered: string[] | null) => Promise<{ ok: true } | { ok: false; code: string }>;
}) {
  const t = useTranslations("admin.providers");
  const tAll = useTranslations();
  const router = useRouter();
  const priceLabel = useModelPriceLabel();
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(offered === null);
  const [ticked, setTicked] = useState(() => new Set(offered ?? models.map((model) => model.id)));
  const [outcome, setOutcome] = useState<{ ok: true } | { ok: false; code: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const items = byFreeFirst(models).map((model) => ({
    id: model.id,
    label: [model.label ?? model.id, priceLabel(model)].filter(Boolean).join(" · ")
  }));
  const shown = new Set(filterModels(items, query));
  const chosen = items.filter((item) => ticked.has(item.id)).map((item) => item.id);

  function toggle(id: string, on: boolean) {
    const next = new Set(ticked);
    if (on) next.add(id);
    else next.delete(id);
    setTicked(next);
  }

  return (
    <form
      className="flex flex-col gap-2"
      onChange={() => setOutcome(null)}
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(async () => {
          const result = await reach(save(all ? null : chosen));
          setOutcome(result);
          if (result.ok) router.refresh();
        });
      }}
    >
      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-semibold text-fg">{t("offered", { label })}</legend>
        <label className="inline-flex min-h-11 items-center gap-2 text-fg">
          <input type="checkbox" checked={all} onChange={(event) => setAll(event.target.checked)} className="size-5 accent-primary-600" />
          <span>{t("allModels")}</span>
        </label>
        {items.length > LONG_LIST && <ModelFilter query={query} onQueryChange={setQuery} matching={shown.size} />}
        <div className="grid gap-x-6 sm:grid-cols-2">
          {items.map((item) => (
            <label key={item.id} hidden={!shown.has(item)} className={`inline-flex min-h-11 items-center gap-2 ${all ? "text-fg-muted" : "text-fg"}`}>
              <input
                type="checkbox"
                checked={all || ticked.has(item.id)}
                disabled={all}
                onChange={(event) => toggle(item.id, event.target.checked)}
                className="size-5 accent-primary-600"
              />
              <span className="break-all">{item.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="font-medium text-fg tabular-nums">
        {all ? t("willOfferAll") : t("willOffer", { count: chosen.length, total: items.length })}
      </p>
      <p className="text-sm text-fg-muted">{t("offeredHelp")}</p>
      {outcome && !outcome.ok && <Alert tone="danger">{tAll(errorMessageKey(outcome.code))}</Alert>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="secondary" pending={pending}>
          {t("saveOffered")}
        </Button>
        <p role="status" className="text-sm text-success-800">
          {outcome?.ok ? t("offeredSaved") : ""}
        </p>
      </div>
    </form>
  );
}
