import NextLink from "next/link";
import type { ComponentProps } from "react";

/**
 * Link that does not fetch its page in advance unless asked (prefetch).
 * By default every link on screen loads its page in the background. A list of
 * 57 members fired dozens of background requests at once, and on an iPhone over
 * mobile data the page the member actually tapped waited behind them.
 * The loading screen still appears at once on tap.
 */
export default function Link({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
