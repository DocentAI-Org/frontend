"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { errorMessageKey } from "@/lib/api/errors";
import { UNREACHABLE, orUnreachable } from "@/lib/unreachable";

import { useReviewLimitText } from "../RepeatedMistakeNotice";
import { type ReviewResult, reviewAction } from "../actions";

/** Asks for the review again when the material had nothing about the mistake: the teacher may have added it. */
export function ReviewAgain({ courseId, submissionId }: { courseId: string; submissionId: string }) {
  const t = useTranslations("student.errorPatterns");
  const tAll = useTranslations();
  const limitText = useReviewLimitText();
  const [error, setError] = useState<ReviewResult | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm text-fg-muted">{t("againHelp")}</p>
      {error && <Alert tone="danger">{limitText(error) ?? tAll(errorMessageKey(error.code))}</Alert>}
      <Button
        type="button"
        variant="secondary"
        icon="refresh-cw"
        pending={pending}
        pendingLabel={t("preparing")}
        onClick={() => {
          setError(null);
          // `undefined` once it worked: the action opens the new review.
          startTransition(async () => setError((await orUnreachable(reviewAction(courseId, submissionId, false, true), { code: UNREACHABLE })) ?? null));
        }}
      >
        {t("again")}
      </Button>
    </div>
  );
}
