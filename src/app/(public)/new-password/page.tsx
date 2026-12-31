import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";

import { Alert } from "@/components/Alert";
import { LinkButton } from "@/components/Button";
import { RECOVERY_COOKIE } from "@/lib/auth/recovery";

import { NewPasswordForm } from "./NewPasswordForm";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("common.auth.newPassword");
  return { title: t("pageTitle") };
}

/** Second half of password recovery (001 FR-040): the link of the email leads here. */
export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string; done?: string }> }) {
  const { error, done } = await searchParams;
  const t = await getTranslations("common");
  const opened = (await cookies()).has(RECOVERY_COOKIE);
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 rounded-xl border border-border bg-surface-raised p-6 sm:p-8">
      {done ? (
        <>
          <h1 className="text-3xl font-semibold text-fg">{t("auth.newPassword.pageTitle")}</h1>
          <Alert tone="success">{t("auth.newPassword.done")}</Alert>
          <LinkButton href="/" iconEnd="chevron-right">
            {t("errors.goHome")}
          </LinkButton>
        </>
      ) : error || !opened ? (
        <LinkProblem unavailable={error === "unavailable"} />
      ) : (
        <>
          <h1 className="text-3xl font-semibold text-fg">{t("auth.newPassword.title")}</h1>
          <NewPasswordForm />
        </>
      )}
    </div>
  );
}

/** The link cannot be used: why, and how to get another one. */
async function LinkProblem({ unavailable }: { unavailable: boolean }) {
  const t = await getTranslations();
  return (
    <>
      <h1 className="text-3xl font-semibold text-fg">{t(unavailable ? "common.auth.newPassword.unavailableTitle" : "common.auth.newPassword.expiredTitle")}</h1>
      <p className="text-fg">{t(unavailable ? "errors.auth_unavailable" : "common.auth.newPassword.expiredBody")}</p>
      <p className="text-fg-muted">{t("common.auth.codeHelp")}</p>
      <LinkButton href="/forgot-password" icon="refresh-cw">
        {t("common.auth.newPassword.askAgain")}
      </LinkButton>
      <LinkButton href="/sign-in" variant="ghost" icon="chevron-left">
        {t("common.auth.backToSignIn")}
      </LinkButton>
    </>
  );
}
