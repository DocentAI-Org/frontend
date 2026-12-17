import type { Schemas } from "@/lib/api/client";

type Model = Schemas["ModelInfo"];
type Choice = Pick<Schemas["ModelChoice"], "provider" | "credential_id" | "model">;

/** A list longer than this gets a filter box (spec 026 FR-006). */
export const LONG_LIST = 20;

const formats = new Map<string, Intl.NumberFormat>();

function usd(value: number, locale: string) {
  // Below one cent, enough digits not to read as 0 (spec 026 edge cases); above, up to four
  // decimals, as OpenRouter's prices have three (0,075 $).
  const tiny = value > 0 && value < 0.01;
  const key = `${locale}:${tiny}`;
  // One formatter per locale and kind: the AI settings label hundreds of models on each keystroke.
  let format = formats.get(key);
  if (!format) {
    const digits = tiny ? { maximumSignificantDigits: 4 } : { minimumFractionDigits: 2, maximumFractionDigits: 4 };
    format = new Intl.NumberFormat(locale, { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", ...digits });
    formats.set(key, format);
  }
  return format.format(value);
}

/** OpenRouter's price of a model per million tokens (backend specs/026), or null when unknown. */
export function modelPrice(model: Model, locale: string): { free: true } | { input: string; output: string } | null {
  if (model.free) return { free: true };
  const input = model.input_price_per_mtok;
  const output = model.output_price_per_mtok;
  if (input == null || output == null) return null;
  return { input: usd(input, locale), output: usd(output, locale) };
}

/** Free models first, otherwise in the given order. */
export function byFreeFirst(models: Model[]): Model[] {
  return [...models.filter((m) => m.free), ...models.filter((m) => !m.free)];
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase();

/** Whether a model's visible label contains the filter, ignoring case and accents. */
export function matchesFilter(label: string, query: string): boolean {
  return fold(label).includes(fold(query.trim()));
}

/**
 * The options a filter leaves, by label or model id (a named model's label does not hold its id);
 * a list too short to have a filter is kept whole.
 */
export function filterModels<T extends { label: string; id: string }>(options: T[], query: string): T[] {
  return options.length > LONG_LIST ? options.filter((o) => matchesFilter(`${o.label} ${o.id}`, query)) : options;
}

/** A model through a source: the provider, the stored key (none: the server's) and the model. */
export function modelKey(choice: Choice): string {
  return `${choice.provider}::${choice.credential_id ?? ""}::${choice.model}`;
}

export function parseModelKey(key: string): Choice {
  const [provider, credential, ...rest] = key.split("::");
  return { provider: provider as Choice["provider"], credential_id: credential || null, model: rest.join("::") };
}
