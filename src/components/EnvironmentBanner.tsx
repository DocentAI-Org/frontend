import { getTranslations } from "next-intl/server";

import { Icon } from "./Icon";

/**
 * The notice on every page of the demo (sample data, shared and reset every hour) and of
 * staging (a test environment: no real data), spec 027 R6. Production shows none.
 */
export async function EnvironmentBanner({ kind }: Readonly<{ kind: "demo" | "staging" }>) {
  const t = await getTranslations("common.environment");
  return (
    <p
      className="flex items-center justify-center gap-2 border-b border-info-200 bg-info-50 px-4 py-2 text-center text-sm text-info-800"
      data-component="EnvironmentBanner"
    >
      <Icon name="info" />
      <span>{t(kind)}</span>
    </p>
  );
}
