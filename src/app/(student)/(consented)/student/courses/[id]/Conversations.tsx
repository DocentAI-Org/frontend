import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { LinkButton } from "@/components/Button";
import { Icon } from "@/components/Icon";
import type { Schemas } from "@/lib/api/client";
import { routes } from "@/lib/routes";

/** Starts another conversation of the course, or opens an earlier one. Nothing until there is one. */
export async function Conversations({
  courseId,
  current,
  items
}: {
  courseId: string;
  current: string | null;
  items: Schemas["StudentConversationSummary"][];
}) {
  const t = await getTranslations("student.chat.conversations");
  const format = await getFormatter();
  const others = items.filter((item) => item.id !== current);
  if (items.length === 0) return null;
  return (
    <nav aria-label={t("label")} className="flex flex-col items-start gap-2" data-component="Conversations">
      {current && (
        <LinkButton href={routes.studentNewConversation(courseId)} variant="secondary" icon="plus">
          {t("new")}
        </LinkButton>
      )}
      {others.length > 0 && (
        <details className="w-full">
          <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-semibold text-fg underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
            <Icon name="message-circle" />
            {t("earlier", { count: others.length })}
          </summary>
          <ul className="mt-2 flex flex-col divide-y divide-border rounded-xl border border-border bg-surface-raised">
            {others.map((item) => (
              <li key={item.id} className="flex flex-col gap-1 px-4 py-3">
                <Link
                  href={routes.studentConversation(courseId, item.id)}
                  className="line-clamp-2 rounded-sm wrap-anywhere text-fg underline decoration-neutral-400 underline-offset-2 hover:decoration-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {item.preview ?? t("untitled")}
                </Link>
                <span className="text-sm text-fg-muted tabular-nums">
                  {format.dateTime(new Date(item.last_message_at), { dateStyle: "long" })}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </nav>
  );
}
