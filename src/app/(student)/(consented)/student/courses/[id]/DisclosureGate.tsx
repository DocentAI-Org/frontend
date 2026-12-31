"use client";

import { useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";

import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import { allowanceKind } from "@/lib/allowance";
import type { Schemas } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/errors";
import { UNREACHABLE, orUnreachable } from "@/lib/unreachable";

import { acknowledgeAction } from "./actions";

/** What the student accepts once per course before the tutor reads anything of theirs (001 FR-010, FR-011). */
export function DisclosureGate({
  courseId,
  allowance,
  onAccepted
}: {
  courseId: string;
  allowance: Schemas["Allowance"];
  onAccepted: () => void;
}) {
  const t = useTranslations("student");
  const tAll = useTranslations();
  const ids = useId();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <section aria-labelledby={`${ids}-ack`} className="max-w-2xl rounded-xl border border-border bg-surface-raised p-6 sm:p-8" data-component="AIDisclosure" data-variant="chat">
      <h2 id={`${ids}-ack`} className="text-2xl font-semibold text-fg">
        {t("chat.disclosure.title")}
      </h2>
      <ul className="mt-4 flex flex-col gap-4">
        {(
          [
            ["sparkles", t("chat.disclosure.ai")],
            ["book-open", t("chat.disclosure.material")],
            ["eye", t("chat.disclosure.review")],
            [
              "message-circle",
              allowance.limit === null
                ? t("allowance.disclosure.none")
                : t(`allowance.disclosure.${allowanceKind(allowance)}`, { limit: allowance.limit })
            ]
          ] as const
        ).map(([icon, text]) => (
          <li key={icon} className="flex gap-4">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border-strong text-fg">
              <Icon name={icon} className="size-5 shrink-0" />
            </span>
            <span className="pt-2 text-fg">{text}</span>
          </li>
        ))}
      </ul>
      <form
        className="mt-6 flex flex-col gap-4 border-t border-border pt-6"
        onSubmit={(event) => {
          event.preventDefault();
          startTransition(async () => {
            const { error: code } = await orUnreachable(acknowledgeAction(courseId), { error: UNREACHABLE });
            if (code) setError(code);
            else onAccepted();
          });
        }}
      >
        {error && <Alert tone="danger">{tAll(errorMessageKey(error))}</Alert>}
        <label className="flex items-start gap-4">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
            className="mt-1 size-5 shrink-0 accent-primary-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          <span className="text-fg">{t("chat.disclosure.ack")}</span>
        </label>
        <Button type="submit" disabled={!checked} pending={pending} className="self-end">
          {t("chat.disclosure.start")}
        </Button>
      </form>
    </section>
  );
}
