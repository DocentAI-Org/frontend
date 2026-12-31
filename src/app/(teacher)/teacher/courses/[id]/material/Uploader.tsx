"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";

import { Alert } from "@/components/Alert";
import { Button } from "@/components/Button";
import { Icon } from "@/components/Icon";
import type { Schemas } from "@/lib/api/client";
import { errorMessageKey } from "@/lib/api/errors";
import { reach } from "@/lib/reach";

import { deleteReplaced } from "./actions";

const ACCEPTED = /\.(pdf|docx|md|markdown)$/i;
const MAX_BYTES = 20 * 1024 * 1024;
// Keys for the rows of this page's uploads; only unique within the page.
let uploads = 0;

type Item = { key: string; name: string; percent: number; error?: string };
type Existing = { id: string; name: string; status: Schemas["Document"]["processing_status"] };
type Sent = { ok: boolean; code?: string; data?: { id: string } };

function send(url: string, file: File, onProgress: (percent: number) => void): Promise<Sent> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    xhr.onload = () => {
      // The hosting can refuse a large body before the app sees it, with an answer that is not JSON.
      if (xhr.status === 413) return resolve({ ok: false, code: "file_too_large" });
      try {
        resolve(JSON.parse(xhr.responseText));
      } catch {
        resolve({ ok: false, code: "unknown" });
      }
    };
    xhr.onerror = () => resolve({ ok: false, code: "api_unreachable" });
    const form = new FormData();
    form.append("file", file);
    xhr.send(form);
  });
}

/** New copy → the document it replaces, by id; it survives a reload while the copy is processed. */
function pendingReplacements(courseId: string) {
  const key = `replacing:${courseId}`;
  const read = (): Record<string, string> => JSON.parse(sessionStorage.getItem(key) ?? "{}");
  const write = (pending: Record<string, string>) => sessionStorage.setItem(key, JSON.stringify(pending));
  return {
    read,
    add: (newId: string, oldId: string) => write({ ...read(), [newId]: oldId }),
    remove: (newId: string) => write(Object.fromEntries(Object.entries(read()).filter(([id]) => id !== newId)))
  };
}

/** Deletes a replaced document once its new copy is ready; `failed` are the ones left to retry. */
function useReplacements(courseId: string, existing: Existing[]) {
  const router = useRouter();
  const deleting = useRef(new Set<string>());
  const [failed, setFailed] = useState<{ newId: string; old: Existing }[]>([]);

  const finish = useCallback(
    async (newId: string, old: Existing) => {
      deleting.current.add(newId);
      setFailed((current) => current.filter((item) => item.newId !== newId));
      const result = await reach(deleteReplaced(courseId, old.id));
      if (!result.ok) return setFailed((current) => [...current, { newId, old }]);
      pendingReplacements(courseId).remove(newId);
      router.refresh();
    },
    [courseId, router]
  );

  useEffect(() => {
    const pending = pendingReplacements(courseId);
    for (const [newId, oldId] of Object.entries(pending.read())) {
      const copy = existing.find((doc) => doc.id === newId);
      const old = existing.find((doc) => doc.id === oldId);
      if (!old || copy?.status === "error") pending.remove(newId);
      else if (copy?.status === "ready" && !deleting.current.has(newId)) void finish(newId, old);
    }
  }, [courseId, existing, finish]);

  return { failed, finish };
}

/**
 * Upload with per-file progress (001 US2 AS2), early type/size checks (AS3) and the
 * duplicate-name choice. The list of documents refreshes once each upload is accepted.
 */
export function Uploader({ courseId, uploadUrl, existing }: { courseId: string; uploadUrl: string; existing: Existing[] }) {
  const t = useTranslations("teacher.material");
  const tAll = useTranslations();
  const format = useFormatter();
  const router = useRouter();
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [duplicates, setDuplicates] = useState<{ file: File; existing: Existing }[]>([]);
  const duplicate = duplicates[0];
  const replacements = useReplacements(courseId, existing);

  // One question per file: closing the dialog moves on to the next.
  useEffect(() => {
    if (duplicate) dialog.current?.showModal();
  }, [duplicate]);

  const update = (key: string, patch: Partial<Item>) =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  async function upload(file: File, replacing?: Existing) {
    uploads += 1;
    const key = `upload-${uploads}`;
    setItems((current) => [...current, { key, name: file.name, percent: 0 }]);
    if (!ACCEPTED.test(file.name)) return update(key, { error: t("error.format") });
    if (file.size > MAX_BYTES) return update(key, { error: t("error.size") });
    const result = await send(uploadUrl, file, (percent) => update(key, { percent }));
    if (!result.ok) {
      const code = result.code ?? "unknown";
      return update(key, {
        error:
          code === "unsupported_file_type" ? t("error.format") : code === "file_too_large" ? t("error.tooLarge") : tAll(errorMessageKey(code))
      });
    }
    if (replacing && result.data) pendingReplacements(courseId).add(result.data.id, replacing.id);
    setItems((current) => current.filter((item) => item.key !== key));
    router.refresh();
  }

  function choose(files: FileList | null) {
    const asked: typeof duplicates = [];
    for (const file of Array.from(files ?? [])) {
      const same = existing.find((doc) => doc.name === file.name);
      if (same) {
        asked.push({ file, existing: same });
      } else {
        void upload(file);
      }
    }
    if (asked.length > 0) setDuplicates((current) => [...current, ...asked]);
    if (input.current) input.current.value = "";
  }

  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-border-strong bg-surface p-6 text-center"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          choose(event.dataTransfer.files);
        }}
        data-component="FileDropzone"
      >
        <Icon name="upload" className="size-6 shrink-0 text-fg-muted" />
        <p className="text-fg">{t("dropzone")}</p>
        <label
          htmlFor={inputId}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-fg-inverse hover:bg-primary-700 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
        >
          {t("dropzoneButton")}
          <input
            ref={input}
            id={inputId}
            type="file"
            multiple
            accept=".pdf,.docx,.md,.markdown"
            className="sr-only"
            onChange={(event) => choose(event.target.files)}
          />
        </label>
        <p className="text-sm text-fg-muted">{t("formats")}</p>
      </div>

      {replacements.failed.map(({ newId, old }) => (
        <Alert key={newId} tone="danger">
          <span>{t("replaceFailed", { name: old.name })}</span>{" "}
          <Button type="button" variant="secondary" onClick={() => void replacements.finish(newId, old)}>
            {tAll("common.actions.retry")}
          </Button>
        </Alert>
      ))}

      {items.length > 0 && (
        <section aria-labelledby="uploads-title" className="flex flex-col gap-4">
          <h2 id="uploads-title" className="text-lg font-semibold text-fg">
            {t("uploadsTitle")}
          </h2>
          <ul className="flex flex-col gap-4">
            {items.map((item) => (
              <li key={item.key} className="flex gap-4 rounded-xl border border-border bg-surface-raised p-4" data-component="FileUploadItem">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface-sunken text-fg">
                  <Icon name="file-text" className="size-5 shrink-0" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="font-medium break-words text-fg">{item.name}</p>
                  {item.error ? (
                    <p role="alert" className="flex items-center gap-2 text-sm text-danger-700">
                      <Icon name="triangle-alert" />
                      <span>{item.error}</span>
                    </p>
                  ) : (
                    <>
                      <p id={`${item.key}-label`} className="text-sm text-fg-muted tabular-nums">
                        {item.percent < 1
                          ? t("status.uploading", { percent: format.number(item.percent, { style: "percent" }) })
                          : t("status.processing")}
                      </p>
                      <progress
                        value={Math.round(item.percent * 100)}
                        max={100}
                        aria-labelledby={`${item.key}-label`}
                        className="h-2 w-full overflow-hidden rounded-sm accent-primary-600"
                      />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <dialog
        ref={dialog}
        aria-labelledby={`${inputId}-dup`}
        className="m-auto w-full max-w-md rounded-xl border border-border bg-surface-raised p-0 text-fg shadow-lg backdrop:bg-neutral-900/50"
        onClose={() => setDuplicates((current) => current.slice(1))}
      >
        {duplicate && (
          <div className="flex flex-col gap-4 p-6">
            <h2 id={`${inputId}-dup`} className="text-xl font-semibold text-fg">
              {t("duplicateTitle")}
            </h2>
            <p className="text-fg-muted">{t("duplicateBody", { name: duplicate.file.name })}</p>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  dialog.current?.close();
                  void upload(duplicate.file);
                }}
              >
                {t("keepBoth")}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  dialog.current?.close();
                  void upload(duplicate.file, duplicate.existing);
                }}
              >
                {t("replace")}
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
