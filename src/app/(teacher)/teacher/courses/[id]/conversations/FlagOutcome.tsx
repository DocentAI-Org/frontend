import { getTranslations } from "next-intl/server";

import { Alert } from "@/components/Alert";
import { errorMessageKey } from "@/lib/api/errors";

/** What happened to the correction, as the flag dialog and the remove action leave it in the URL. */
export async function FlagOutcome({ saved, removed, error }: { saved?: string; removed?: string; error?: string }) {
  const t = await getTranslations();
  if (error) return <Alert tone="danger">{t(errorMessageKey(error))}</Alert>;
  if (removed) return <Alert tone="success">{t("teacher.flags.removed")}</Alert>;
  return saved ? <Alert tone="success">{t("teacher.flags.saved")}</Alert> : null;
}
