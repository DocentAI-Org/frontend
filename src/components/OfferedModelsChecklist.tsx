"use client";

import { useState } from "react";

import type { Schemas } from "@/lib/api/client";
import { byFreeFirst, filterModels, LONG_LIST } from "@/lib/models";

import { ModelFilter, useModelPriceLabel } from "./ModelFilter";

/**
 * The models of a stored key the admin offers to courses (backend specs/019), free first with
 * their prices; a long list (OpenRouter's) gets a filter (spec 026 US3). Checkboxes the filter
 * hides stay in the form, so what was ticked is still saved.
 */
export function OfferedModelsChecklist({ models, offered }: { models: Schemas["ModelInfo"][]; offered: string[] | null }) {
  const priceLabel = useModelPriceLabel();
  const [query, setQuery] = useState("");
  const items = byFreeFirst(models).map((model) => ({
    id: model.id,
    label: [model.label ?? model.id, priceLabel(model)].filter(Boolean).join(" · ")
  }));
  const shown = new Set(filterModels(items, query));
  return (
    <>
      {items.length > LONG_LIST && <ModelFilter query={query} onQueryChange={setQuery} matching={shown.size} />}
      <div className="grid gap-x-6 sm:grid-cols-2">
        {items.map((item) => (
          <label key={item.id} hidden={!shown.has(item)} className="inline-flex min-h-11 items-center gap-2 text-fg">
            <input
              type="checkbox"
              name="model"
              value={item.id}
              defaultChecked={offered === null || offered.includes(item.id)}
              className="size-5 accent-primary-600"
            />
            <span className="break-all">{item.label}</span>
          </label>
        ))}
      </div>
    </>
  );
}
