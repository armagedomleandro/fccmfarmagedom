import type { ReactNode } from "react";
import { cx } from "@/utils/cx";

export type StatusTone = "is-ok" | "is-warn" | "is-danger" | "is-info" | "is-accent" | "";

/** Colour + dot + text badge — colour is never the only state signal. */
export function StatusPill({ children, tone = "", dot = true }: { children: ReactNode; tone?: StatusTone; dot?: boolean }) {
  return (
    <span className={cx("status-pill", tone)}>
      {dot ? <span className="status-dot" aria-hidden /> : null}
      {children}
    </span>
  );
}
