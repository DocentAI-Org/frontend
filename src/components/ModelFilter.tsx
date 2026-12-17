"use client";

import { useLocale, useTranslations } from "next-intl";

import type { Schemas } from "@/lib/api/client";
import { modelPrice } from "@/lib/models";

import { TextField } from "./TextField";

/**
 * ModelFilter: narrows a long list of models (spec 026 FR-006). The owner filters its own items
 * with `filterModels` and passes how many match, which is announced politely.
 */
export function ModelFilter({ query, onQueryChange, matching }: { query: string; onQueryChange: (query: string) => void; matching: number }) {
  const t = useTranslations("common.ai.filter");
  return (
    <div className="flex flex-col gap-1" data-component="ModelFilter">
      <TextField
        type="search"
        label={t("label")}
        hint={t("hint")}
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        // Enter would submit the settings around it, half edited.
        onKeyDown={(event) => {
          if (event.key === "Enter") event.preventDefault();
        }}
        autoComplete="off"
        spellCheck={false}
      />
      <p role="status" className="text-sm text-fg-muted">
        {matching ? t("matching", { count: matching }) : t("none")}
      </p>
    </div>
  );
}

/** "Free", or a model's input / output price per million tokens; null when unknown (spec 026). */
export function useModelPriceLabel() {
  const t = useTranslations("common.ai.models");
  const locale = useLocale();
  return (model: Schemas["ModelInfo"]) => {
    const price = modelPrice(model, locale);
    if (!price) return null;
    return "free" in price ? t("free") : t("price", price);
  };
}
