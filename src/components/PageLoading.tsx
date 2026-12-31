import { useTranslations } from "next-intl";

/** What a student sees while the next page loads, instead of a tap that seems to do nothing. */
export function PageLoading() {
  const t = useTranslations("common.states");
  return (
    <div role="status" className="flex max-w-3xl flex-col gap-6" data-component="PageLoading">
      <span className="text-fg-muted">{t("loading")}</span>
      <span aria-hidden="true" className="h-8 w-2/3 rounded-md bg-surface-sunken motion-safe:animate-pulse" />
      <span aria-hidden="true" className="h-40 rounded-xl bg-surface-sunken motion-safe:animate-pulse" />
    </div>
  );
}
