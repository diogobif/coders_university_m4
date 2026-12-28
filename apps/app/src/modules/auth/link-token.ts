import { useEffect, useState } from "react";

/** Reads `?token=` of an email link. An empty token counts as missing. */
export function parseLinkToken({ token }: Record<string, unknown>): { token?: string } {
  return { token: typeof token === "string" && token !== "" ? token : undefined };
}

/** Keeps the token in memory and removes it from the address, so that it is not left behind. */
export function useLinkToken(tokenInAddress: string | undefined, removeFromAddress: () => void) {
  const [token] = useState(tokenInAddress);
  useEffect(() => {
    if (tokenInAddress !== undefined) {
      removeFromAddress();
    }
  }, [tokenInAddress, removeFromAddress]);
  return token;
}
