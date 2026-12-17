import { describe, expect, it } from "vitest";

import { credentialFromForm } from "@/lib/credentials";

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe("credentialFromForm", () => {
  // spec 026 US1 AS1: OpenRouter needs no API address.
  it("takes an OpenRouter key with a name and a key, and no address", () => {
    const result = credentialFromForm(form({ provider: "openrouter", label: "OpenRouter UNI", api_key: "sk-or-0123456789" }));
    expect(result).toEqual({
      body: { provider: "openrouter", label: "OpenRouter UNI", api_key: "sk-or-0123456789", base_url: null },
      values: { provider: "openrouter", label: "OpenRouter UNI", base_url: "" }
    });
  });

  it("ignores an address typed for OpenRouter", () => {
    const result = credentialFromForm(
      form({ provider: "openrouter", label: "OR", api_key: "sk-or-0123456789", base_url: "https://example.org/v1" })
    );
    expect("body" in result && result.body.base_url).toBeNull();
  });

  it("still asks an OpenAI-compatible key for its address", () => {
    const result = credentialFromForm(form({ provider: "openai_compatible", label: "Mistral", api_key: "sk-0123456789" }));
    expect(result).toMatchObject({ state: { urlError: true } });
  });
});
