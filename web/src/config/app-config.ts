import packageJson from "../../package.json";

import { t } from "@/i18n";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: "Humus",
  version: packageJson.version,
  copyright: `© ${currentYear}, Humus.`,
  meta: {
    title: t("Humus — Autonomous Penetration Testing Console"),
    description: t("Console for the LLM-driven autonomous penetration testing system"),
  },
};
