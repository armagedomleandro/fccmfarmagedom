"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { animate, createScope, type Scope } from "animejs";
import { Button, type ButtonProps } from "@/components/base/buttons/button";
import { Spinner } from "@/components/base/spinner/spinner";
import { cx } from "@/utils/cx";
import { prefersReducedMotion } from "@/components/motion/use-anime-scope";

export interface SubmitButtonProps extends Omit<ButtonProps, "type" | "children"> {
  children: ReactNode;
  pendingLabel?: string;
  /** When true, shows the pending state without disabling the button (e.g. multiple submit_intent buttons). */
  keepEnabled?: boolean;
}

/**
 * Form submit button built on BoardUI Button. Reads useFormStatus so every
 * server-action form gets a pending state, and plays a short Anime.js press
 * pulse when the submission starts (150-300ms, skipped for reduced motion).
 */
export function SubmitButton({
  children,
  pendingLabel = "Salvando...",
  keepEnabled = false,
  disabled,
  className,
  leadingIcon,
  variant,
  size,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  const ref = useRef<HTMLButtonElement>(null);
  const scopeRef = useRef<Scope | null>(null);

  useEffect(() => {
    const scope = createScope({ root: ref });
    scope.add("pulse", () => {
      const node = ref.current;
      if (!node || prefersReducedMotion()) return;
      animate(node, {
        scale: [1, 0.965, 1],
        duration: 240,
        ease: "outQuad",
      });
    });
    scopeRef.current = scope;
    return () => {
      scope.revert();
      scopeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (pending && ref.current) scopeRef.current?.methods.pulse();
  }, [pending]);

  return (
    <Button
      ref={ref}
      type="submit"
      variant={variant}
      size={size}
      leadingIcon={pending ? undefined : leadingIcon}
      disabled={disabled || (pending && !keepEnabled)}
      aria-busy={pending || undefined}
      className={cx("h-11 rounded-xl px-4 text-body-medium", className)}
      {...props}
    >
      {pending ? (
        <span className="inline-flex items-center gap-2">
          <Spinner size="sm" className="text-current" aria-hidden />
          <span>{pendingLabel}</span>
        </span>
      ) : (
        children
      )}
    </Button>
  );
}
