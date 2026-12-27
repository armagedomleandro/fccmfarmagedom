"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { createScope, type Scope } from "animejs";

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export type { Scope };

/**
 * Creates an Anime.js v4 scope bound to a DOM ref. Every animation registered
 * inside the setup callback (or through a named scope method) is reverted when
 * the component unmounts or when the returned cleanup runs.
 *
 * Setup runs once on mount; use the returned `scopeRef` in event handlers via
 * `scopeRef.current?.methods.<name>(...)`.
 */
export function useAnimeScope<T extends HTMLElement>(setup: (scope: Scope) => void) {
  const rootRef = useRef<T>(null);
  const scopeRef = useRef<Scope | null>(null);
  const setupRef = useRef(setup);
  setupRef.current = setup;

  useEffect(() => {
    const scope = createScope({ root: rootRef });
    setupRef.current(scope);
    scopeRef.current = scope;
    return () => {
      scope.revert();
      scopeRef.current = null;
    };
  }, []);

  return { rootRef, scopeRef };
}

export type AnimeScopeRef = RefObject<Scope | null>;

/** Runs a named scope method when it exists. No-op before mount. */
export function playScope(scopeRef: AnimeScopeRef, method: string, ...args: unknown[]) {
  const scope = scopeRef.current;
  const fn = scope?.methods?.[method];
  if (typeof fn === "function") fn(...args);
}

/** Tiny helper for rendering a fragment from conditional children. */
export function optional(value: ReactNode) {
  return value ?? null;
}
