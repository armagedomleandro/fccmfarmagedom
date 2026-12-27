"use client";

import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { TemplateCopyProvider } from "@/components/foundations/template-copy/template-copy";

const ptBR: Record<string, string> = {
  "Use light mode": "Usar tema claro",
  "Use dark mode": "Usar tema escuro",
  "Light mode": "Tema claro",
  "Dark mode": "Tema escuro",
  Theme: "Tema",
  "Toggle theme": "Alternar tema",
  "Light": "Claro",
  "Dark": "Escuro",
};

const translate = (text: string) => ptBR[text] ?? text;

/** BoardUI ThemeToggle with Portuguese labels; reads/writes `boardui:theme`. */
export function ThemeControl({ className, size = "small" }: { className?: string; size?: "small" | "medium" }) {
  return (
    <TemplateCopyProvider translate={translate}>
      <ThemeToggle appearance="segmented" size={size} className={className} />
    </TemplateCopyProvider>
  );
}
