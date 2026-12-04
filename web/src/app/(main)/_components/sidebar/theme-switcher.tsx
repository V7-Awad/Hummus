"use client";

import { Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { persistPreference } from "@/lib/preferences/preferences-storage";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

export function ThemeSwitcher() {
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);

  const toggleTheme = () => {
    const nextTheme = themeMode === "dark" ? "light" : "dark";
    setThemeMode(nextTheme);
    void persistPreference("theme_mode", nextTheme);
  };

  const nextThemeLabel = themeMode === "dark" ? t("Light") : t("Dark");

  return (
    <Button
      size="icon"
      onClick={toggleTheme}
      aria-label={t("Switch to {theme} mode", { theme: nextThemeLabel })}
    >
      <Sun className="hidden dark:block" />
      <Moon className="block dark:hidden" />
    </Button>
  );
}
