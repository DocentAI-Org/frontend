import type { Schemas } from "@/lib/api/client";

type Model = Schemas["ModelInfo"];
type Choice = Pick<Schemas["ModelChoice"], "provider" | "credential_id" | "model">;

export function modelPrice(_model: Model, _locale: string): { free: true } | { input: string; output: string } | null {
  throw new Error("not implemented");
}
export function byFreeFirst(_models: Model[]): Model[] {
  throw new Error("not implemented");
}
export function matchesFilter(_label: string, _query: string): boolean {
  throw new Error("not implemented");
}
export function modelKey(_choice: Choice): string {
  throw new Error("not implemented");
}
export function parseModelKey(_key: string): Choice {
  throw new Error("not implemented");
}
