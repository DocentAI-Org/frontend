import { describe, expect, it } from "vitest";

import type { Schemas } from "@/lib/api/client";
import { byFreeFirst, filterModels, matchesFilter, modelKey, modelPrice, parseModelKey } from "@/lib/models";

const model = (id: string, input: number | null, output: number | null, free = false): Schemas["ModelInfo"] => ({
  id,
  input_price_per_mtok: input,
  output_price_per_mtok: output,
  free
});

// Narrow no-break spaces and no-break spaces from Intl, as plain spaces.
const plain = (text: string | null) => text?.replace(/[  ]/g, " ");

describe("modelPrice (spec 026 US2)", () => {
  it("says a free model is free", () => {
    expect(modelPrice(model("meta-llama/llama-3.3-70b-instruct:free", 0, 0, true), "es")).toEqual({ free: true });
  });

  it("gives input and output prices per million tokens in the locale's format", () => {
    const es = modelPrice(model("openai/gpt-4o-mini", 0.15, 0.6), "es");
    expect(es && "input" in es && [plain(es.input), plain(es.output)]).toEqual(["0,15 $", "0,60 $"]);
    const en = modelPrice(model("openai/gpt-4o-mini", 0.15, 0.6), "en");
    expect(en && "input" in en && [en.input, en.output]).toEqual(["$0.15", "$0.60"]);
  });

  it("does not round a price below one cent to zero", () => {
    const price = modelPrice(model("liquid/lfm-7b", 0.0075, 0.01), "en");
    expect(price && "input" in price && [price.input, price.output]).toEqual(["$0.0075", "$0.01"]);
  });

  // Real OpenRouter prices have three decimals (review 2026-12-17): never rounded to two.
  it("keeps a third and fourth decimal", () => {
    const price = modelPrice(model("x/cheap", 0.075, 0.125), "en");
    expect(price && "input" in price && [price.input, price.output]).toEqual(["$0.075", "$0.125"]);
    const tiny = modelPrice(model("x/tiny", 0.0125, 0.6), "en");
    expect(tiny && "input" in tiny && tiny.input).toBe("$0.0125");
  });

  it("gives nothing when a price is unknown, and never calls such a model free", () => {
    expect(modelPrice(model("openrouter/auto", null, null), "es")).toBeNull();
    expect(modelPrice(model("x/half", 0.1, null), "es")).toBeNull();
  });

  it("gives nothing for models of other providers (no prices)", () => {
    expect(modelPrice({ id: "qwen2.5:7b", free: false }, "es")).toBeNull();
  });
});

describe("byFreeFirst", () => {
  it("puts free models first and keeps the given order otherwise", () => {
    const list = [model("a", 1, 1), model("b:free", 0, 0, true), model("c", 2, 2), model("d:free", 0, 0, true)];
    expect(byFreeFirst(list).map((m) => m.id)).toEqual(["b:free", "d:free", "a", "c"]);
  });
});

describe("matchesFilter", () => {
  const label = "Meta: Llama 3.3 70B Instruct (free) · Gratis · OpenRouter";

  it("matches any part of the label, ignoring case and accents", () => {
    expect(matchesFilter(label, "LLAMA")).toBe(true);
    expect(matchesFilter(label, "gratis")).toBe(true);
    expect(matchesFilter("Mistral · Clave del estudio", "estúdio")).toBe(true);
    expect(matchesFilter(label, "gemma")).toBe(false);
  });

  it("matches everything with an empty or blank filter", () => {
    expect(matchesFilter(label, "")).toBe(true);
    expect(matchesFilter(label, "   ")).toBe(true);
  });
});

describe("filterModels", () => {
  const long = Array.from({ length: 25 }, (_, i) => ({ id: `vendor/model-${i}`, label: `Vendor: Model ${i}` }));
  const llama = { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Meta: Llama 3.3 70B Instruct (free) · Gratis · OpenRouter" };

  // spec 026 US2 AS7: "by name or id", and a named model's id is not in its label.
  it("finds a model by its id as well as by its label", () => {
    expect(filterModels([...long, llama], "meta-llama/")).toEqual([llama]);
    expect(filterModels([...long, llama], "70b instruct")).toEqual([llama]);
  });

  it("keeps a short list whole", () => {
    expect(filterModels([llama], "nothing")).toEqual([llama]);
  });
});

describe("modelKey", () => {
  it("keeps a model id with a slash and a :free suffix intact", () => {
    const choice = { provider: "openrouter" as const, credential_id: null, model: "meta-llama/llama-3.3-70b-instruct:free" };
    expect(parseModelKey(modelKey(choice))).toEqual(choice);
  });

  it("keeps the stored key of a choice", () => {
    const choice = { provider: "openai" as const, credential_id: "k1", model: "gpt-test" };
    expect(parseModelKey(modelKey(choice))).toEqual(choice);
  });
});
