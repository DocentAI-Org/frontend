"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { type NewPasswordState, saveNewPassword } from "@/app/actions/session";
import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { TextField } from "@/components/TextField";

const MESSAGES = {
  same: "common.auth.newPassword.same",
  rejected: "common.auth.newPassword.rejected",
  rate_limited: "common.auth.rateLimited",
  unavailable: "errors.auth_unavailable"
} as const;

export function NewPasswordForm() {
  const t = useTranslations();
  const [{ error }, action, pending] = useActionState<NewPasswordState, FormData>(saveNewPassword, {});
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {error && error !== "length" && error !== "mismatch" && <Alert tone="danger">{t(MESSAGES[error])}</Alert>}
      <TextField
        name="password"
        type="password"
        label={t("common.auth.newPassword.password")}
        hint={t("common.auth.newPassword.hint")}
        error={error === "length" ? t("common.auth.newPassword.length") : undefined}
        autoComplete="new-password"
        required
      />
      <TextField
        name="confirm"
        type="password"
        label={t("common.auth.newPassword.confirm")}
        error={error === "mismatch" ? t("common.auth.newPassword.mismatch") : undefined}
        autoComplete="new-password"
        required
      />
      <Button type="submit" pending={pending} pendingLabel={t("common.auth.newPassword.saving")} className="w-full">
        {t("common.auth.newPassword.save")}
      </Button>
    </form>
  );
}
