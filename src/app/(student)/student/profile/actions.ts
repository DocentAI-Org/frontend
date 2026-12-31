"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { revokeConsent } from "@/lib/api/consent";

export async function revokeConsentAction() {
  const result = await revokeConsent();
  revalidatePath("/student/profile");
  redirect((result.ok ? "/student/profile" : `/student/profile?done=error:${result.code}`) as Route);
}
