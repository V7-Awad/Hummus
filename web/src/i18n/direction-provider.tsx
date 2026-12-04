"use client";

import type { ReactNode } from "react";

import { DirectionProvider } from "@/components/ui/direction";
import { direction } from "@/i18n";

/** Share locale direction with portaled menus and directional keyboard controls. */
export function LocaleDirectionProvider({ children }: { readonly children: ReactNode }) {
  return <DirectionProvider dir={direction}>{children}</DirectionProvider>;
}
