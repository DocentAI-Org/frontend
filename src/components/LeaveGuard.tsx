"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { type RefObject, useEffect, useId, useRef, useState } from "react";

import { Button } from "./Button";

/** Warns before closing the tab and before following an in-app link with unsaved changes (001 US3 AS3). */
export function LeaveGuard({ isDirty }: { isDirty: () => boolean }) {
  const t = useTranslations("common.leave");
  const router = useRouter();
  const titleId = useId();
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (isDirty()) event.preventDefault();
    };
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest("a[href]");
      const href = link?.getAttribute("href");
      if (!link || !href || href.startsWith("#") || link.getAttribute("target") === "_blank" || link.hasAttribute("download") || !isDirty()) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(href);
      dialog.current?.showModal();
    };
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [isDirty]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="m-auto w-full max-w-md rounded-xl border border-border bg-surface-raised p-0 text-fg shadow-lg backdrop:bg-neutral-900/50"
      data-component="LeaveGuard"
    >
      <div className="flex flex-col gap-4 p-6">
        <h2 id={titleId} className="text-xl font-semibold text-fg">
          {t("title")}
        </h2>
        <p className="text-fg-muted">{t("body")}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
            {t("keepEditing")}
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              dialog.current?.close();
              if (leaveTo) router.push(leaveTo as Parameters<typeof router.push>[0]);
            }}
          >
            {t("leave")}
          </Button>
        </div>
      </div>
    </dialog>
  );
}

/** What an uncontrolled form sends, without the fields that are never saved. */
function sent(data: FormData, unsaved: string): string {
  return JSON.stringify([...data].filter(([name]) => !unsaved || !name.startsWith(unsaved)));
}

/** Whether an uncontrolled form differs from when it was shown or last saved. `unsaved` prefixes the fields to ignore. */
export function useUnsavedForm(form: RefObject<HTMLFormElement | null>, unsaved = "") {
  const saved = useRef<string | null>(null);
  useEffect(() => {
    if (form.current) saved.current = sent(new FormData(form.current), unsaved);
  }, [form, unsaved]);
  return {
    isDirty: () => form.current !== null && saved.current !== null && sent(new FormData(form.current), unsaved) !== saved.current,
    markSaved: (data: FormData) => {
      saved.current = sent(data, unsaved);
    }
  };
}
