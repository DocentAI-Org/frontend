"use client";

import { NextIntlClientProvider } from "next-intl";
import { useSyncExternalStore } from "react";

import { UnexpectedError } from "@/components/UnexpectedError";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, matchLocale } from "@/i18n/locales";

import en from "../../messages/en.json";
import es from "../../messages/es.json";

import "./globals.css";

const MESSAGES = {
  en: { common: { errors: en.common.errors, actions: en.common.actions } },
  es: { common: { errors: es.common.errors, actions: es.common.actions } }
};

function browserLocale() {
  const stored = new RegExp(`(?:^|; )${LOCALE_COOKIE}=(\\w+)`).exec(document.cookie)?.[1];
  return isLocale(stored) ? stored : matchLocale(navigator.language);
}

const unchanging = () => () => {};

/** The root layout failed, and with it the locale and the messages that it gives to the pages. */
export default function GlobalError({ retry }: { retry: () => void }) {
  const locale = useSyncExternalStore(unchanging, browserLocale, () => DEFAULT_LOCALE);
  return (
    <html lang={locale}>
      <body>
        <title>DocentAI</title>
        <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
          <main className="px-4 py-8 font-sans text-fg antialiased sm:px-6 lg:py-16">
            <UnexpectedError onRetry={retry} />
          </main>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
