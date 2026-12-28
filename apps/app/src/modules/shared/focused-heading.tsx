import { type ReactNode, useEffect, useRef } from "react";

/**
 * The heading of content that replaces what the user was working on. It takes the focus, so that
 * screen readers announce it and the keyboard continues from there.
 */
export function FocusedHeading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <h1
      ref={heading}
      tabIndex={-1}
      className="text-3xl font-semibold tracking-tight text-balance wrap-anywhere outline-none"
    >
      {children}
    </h1>
  );
}
