"use client";
import { useSyncExternalStore } from "react";
import { IconMoon, IconSun } from "@tabler/icons-react";
import {
  isDarkTheme,
  subscribeTheme,
  toggleTheme,
} from "@konseling/domain/theme";

export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, () => false);
  const label = dark ? "Aktifkan mode terang" : "Aktifkan mode gelap";
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-label={label}
      title={label}
      aria-pressed={dark}
      onClick={toggleTheme}
    >
      {dark ? (
        <IconSun size={20} aria-hidden="true" />
      ) : (
        <IconMoon size={20} aria-hidden="true" />
      )}
    </button>
  );
}
