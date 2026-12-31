import { unstable_rethrow } from "next/navigation";

type Unreachable = { ok: false; code: string };

/** A Server Action called from the browser: when the call itself fails, the same failure as an API that does not answer. */
export async function reach<T>(call: Promise<T>): Promise<T | Unreachable> {
  try {
    return await call;
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, code: "api_unreachable" };
  }
}
