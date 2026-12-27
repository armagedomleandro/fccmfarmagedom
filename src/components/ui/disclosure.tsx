import type { ReactNode } from "react";
import { RiArrowDownSLine } from "@remixicon/react";
import { cx } from "@/utils/cx";

/** Styled native `<details>` disclosure (works without client JS). */
export function Disclosure({
  summary,
  children,
  className,
  plain = false,
  defaultOpen = false,
}: {
  summary: ReactNode;
  children: ReactNode;
  className?: string;
  plain?: boolean;
  defaultOpen?: boolean;
}) {
  return (
    <details className={cx("disclosure", plain && "disclosure-plain", className)} open={defaultOpen || undefined}>
      <summary>
        <span>{summary}</span>
        <RiArrowDownSLine aria-hidden />
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}
