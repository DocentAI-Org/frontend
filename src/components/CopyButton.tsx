"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "./Button";

/** Copies `value` and says, politely, whether it was copied: the value stays on the page to copy by hand. */
export function CopyButton({
  value,
  label,
  copiedLabel,
  onCopied
}: {
  value: string;
  label: string;
  copiedLabel: string;
  onCopied?: () => void;
}) {
  const t = useTranslations("common.actions");
  const [outcome, setOutcome] = useState<"copied" | "failed" | null>(null);
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant="secondary"
        icon="copy"
        className="min-h-9 shrink-0 whitespace-nowrap"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setOutcome("copied");
            onCopied?.();
          } catch {
            setOutcome("failed");
          }
        }}
      >
        {label}
      </Button>
      <span role="status" className={`text-sm font-semibold ${outcome === "failed" ? "text-danger-700" : "text-success-800"}`}>
        {outcome === "copied" && copiedLabel}
        {outcome === "failed" && t("copyFailed")}
      </span>
    </span>
  );
}
