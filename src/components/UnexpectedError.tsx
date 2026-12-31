"use client";

import { useTranslations } from "next-intl";

import { Button, LinkButton } from "./Button";
import { FocusedHeading } from "./FocusedHeading";

/** What replaces a page that failed: what happened, another try and the way home (001 FR-001). */
export function UnexpectedError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("common");
  return (
    <section
      className="mx-auto flex w-full max-w-xl flex-col items-start gap-4 rounded-xl border border-danger-200 bg-danger-50 p-6 sm:p-10"
      data-component="UnexpectedError"
    >
      <FocusedHeading level="h1" className="text-3xl font-semibold text-fg">
        {t("errors.unexpectedTitle")}
      </FocusedHeading>
      <p className="max-w-prose text-fg">{t("errors.unexpectedBody")}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" icon="refresh-cw" onClick={onRetry}>
          {t("actions.retry")}
        </Button>
        <LinkButton href="/" variant="ghost">
          {t("errors.goHome")}
        </LinkButton>
      </div>
    </section>
  );
}
