import { Redirect } from "./helpers";

/** `next/navigation` for Server Actions: `redirect` throws, and `redirectOf` reads where to. */
export const redirect = (url: string): never => {
  throw new Redirect(url);
};
