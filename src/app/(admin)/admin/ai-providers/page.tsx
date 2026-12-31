import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { Alert } from "@/components/Alert";
import { CredentialForm } from "@/components/CredentialForm";
import { CredentialList } from "@/components/CredentialList";
import { ErrorState } from "@/components/ErrorState";
import { OfferedModelsForm } from "@/components/OfferedModelsForm";
import { PageHeader } from "@/components/PageHeader";
import { getCredentialModels, listStudyCredentials } from "@/lib/api/admin";
import type { Schemas } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/errors";

import { createStudyCredentialAction, deleteStudyCredentialAction, saveOfferedModelsAction } from "../actions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("admin.providers");
  return { title: t("pageTitle") };
}

/** The models of a study key that courses may use (019 US3). */
async function OfferedModels({ credential }: { credential: Schemas["Credential"] }) {
  const t = await getTranslations("admin.providers");
  const models = await getCredentialModels(credential.id);
  if (!models.ok || !models.data.reachable) return <p className="text-sm text-fg-muted">{t("modelsUnreachable")}</p>;
  return (
    <OfferedModelsForm
      label={credential.label}
      models={models.data.models}
      offered={credential.offered_models}
      save={saveOfferedModelsAction.bind(null, credential.id)}
    />
  );
}

/** Keys for commercial models: the server's and the study's (019 US3). */
export default async function AIProvidersPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const tAll = await getTranslations();
  const t = await getTranslations("admin.providers");
  const credentials = await listStudyCredentials();
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader title={t("title")} lead={t("lead")} />
      {error && <Alert tone="danger">{tAll(errorMessageKey(error))}</Alert>}
      {!credentials.ok ? (
        <ErrorState code={credentials.code} />
      ) : (
        <>
          <section aria-labelledby="server-keys" className="flex flex-col gap-2 rounded-xl border border-border bg-surface-raised p-4 sm:p-6">
            <h2 id="server-keys" className="text-xl font-semibold text-fg">
              {t("serverTitle")}
            </h2>
            <p className="text-sm text-fg-muted">{t("serverHelp")}</p>
            <ul className="list-inside list-disc text-fg">
              {credentials.data.server.map((key) => (
                <li key={key.provider}>{key.label}</li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="study-keys" className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-4 sm:p-6">
            <h2 id="study-keys" className="text-xl font-semibold text-fg">
              {t("studyTitle")}
            </h2>
            <p className="text-sm text-fg-muted">{t("studyHelp")}</p>
            <CredentialList
              credentials={credentials.data.items}
              remove={deleteStudyCredentialAction}
              extra={(credential) => <OfferedModels credential={credential} />}
            />
          </section>
          <section aria-labelledby="add-key" className="flex flex-col gap-4 rounded-xl border border-border bg-surface-raised p-4 sm:p-6">
            <h2 id="add-key" className="text-xl font-semibold text-fg">
              {t("addTitle")}
            </h2>
            <p className="text-sm text-fg-muted">{t("addHelp")}</p>
            <CredentialForm action={createStudyCredentialAction} />
          </section>
        </>
      )}
    </div>
  );
}
