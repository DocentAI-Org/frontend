import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { signOut } from "@/app/actions/session";
import { Button } from "@/components/Button";
import { ErrorState } from "@/components/ErrorState";
import { PublicFrame } from "@/components/PublicFrame";
import { getMe } from "@/lib/api/me";
import { ROLE_HOME } from "@/lib/auth/home";

/**
 * Sends each user to their role's home (001 US7 AS2); the proxy handles signed-out visitors and
 * `getMe` an expired session. Any other failure is shown here: the proxy would send a signed-in
 * user back from the sign-in form, endlessly.
 */
export default async function Home() {
  const me = await getMe();
  if (me.ok) redirect(ROLE_HOME[me.data.role]);
  const t = await getTranslations("common.actions");
  return (
    <PublicFrame>
      <ErrorState code={me.code} />
      <form action={signOut} className="mt-4 flex justify-center">
        <Button type="submit" variant="ghost" icon="log-out">
          {t("signOut")}
        </Button>
      </form>
    </PublicFrame>
  );
}
