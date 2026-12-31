import { unstable_rethrow } from "next/navigation";

export const UNREACHABLE = "api_unreachable";

/**
 * The outcome of a server action, or `otherwise` if the call never got there (no signal, gateway
 * timeout). Uncaught, that rejection would replace the whole screen with the error page. The
 * action's own redirect also arrives as a rejection and goes through.
 */
export async function orUnreachable<T, F>(action: Promise<T>, otherwise: F): Promise<T | F> {
  try {
    return await action;
  } catch (error) {
    unstable_rethrow(error);
    return otherwise;
  }
}
