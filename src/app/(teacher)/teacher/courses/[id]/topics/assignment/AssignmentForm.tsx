"use client";

import { type ReactNode, useRef } from "react";

import { LeaveGuard } from "@/components/LeaveGuard";

/** The sections' form, which warns before leaving while a chosen topic is not the saved one. */
export function AssignmentForm({ action, children }: { action: (form: FormData) => Promise<void>; children: ReactNode }) {
  const form = useRef<HTMLFormElement>(null);
  const isDirty = () => {
    if (!form.current) return false;
    const data = new FormData(form.current);
    return data.getAll("key").some((key) => {
      const [, , savedTopic = ""] = String(data.get(`current:${key}`)).split("|");
      return data.get(`topic:${key}`) !== savedTopic;
    });
  };
  return (
    <form ref={form} action={action} className="flex flex-col gap-6">
      {children}
      <LeaveGuard isDirty={isDirty} />
    </form>
  );
}
