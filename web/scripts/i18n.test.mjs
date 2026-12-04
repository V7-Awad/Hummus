import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const sourceURL = new URL("../src/i18n/index.ts", import.meta.url);
const require = createRequire(sourceURL);
const code = ts.transpileModule(readFileSync(sourceURL, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const arabic = JSON.parse(readFileSync(new URL("../src/i18n/locales/ar.json", import.meta.url), "utf8"));
const bootModule = { exports: {}, require };
vm.runInNewContext(ts.transpileModule(readFileSync(new URL("../src/scripts/locale-boot.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText, bootModule);
const bootCode = bootModule.exports.LocaleBootScript().props.dangerouslySetInnerHTML.__html;

function load({ saved = null, languages = ["en-US"], language = "en-US", blocked = false, server = false } = {}) {
  const writes = [];
  let reloads = 0;
  const context = { exports: {}, require };
  if (!server) {
    context.document = { documentElement: { lang: "en", dir: "ltr" } };
    context.window = {
      localStorage: {
        getItem(key) {
          assert.equal(key, "humus.locale");
          if (blocked) throw new Error("Storage blocked");
          return saved;
        },
        setItem(key, value) {
          if (blocked) throw new Error("Storage blocked");
          writes.push([key, value]);
        },
      },
      navigator: { languages, language },
      location: { reload: () => { reloads++; } },
    };
  }
  vm.runInNewContext(code, context, { filename: "i18n/index.js" });
  return { api: context.exports, document: context.document, writes, reloads: () => reloads };
}

function boot(saved, blocked = false) {
  const document = { documentElement: { lang: "ar", dir: "rtl" } };
  vm.runInNewContext(bootCode, {
    document,
    window: {
      get navigator() { throw new Error("Browser language must not be inspected"); },
      localStorage: {
        getItem(key) {
          assert.equal(key, "humus.locale");
          if (blocked) throw new Error("Storage blocked");
          return saved;
        },
      },
    },
  });
  return document.documentElement;
}

test("static export remains English and locale switching is safe without a browser", () => {
  const { api } = load({ server: true });
  assert.equal(api.DEFAULT_LOCALE, "en");
  assert.deepEqual(Array.from(api.LOCALES, ({ code }) => code), ["en", "ar"]);
  assert.equal(api.locale, "en");
  assert.equal(api.direction, "ltr");
  assert.equal(api.intlLocale, "en-US");
  assert.equal(api.t("Unknown {value}", { value: 3 }), "Unknown 3");
  assert.doesNotThrow(() => api.setLocale("ar"));
});

test("English is the default regardless of browser languages", () => {
  for (const tag of ["ar", "ar-SA", "tr-TR", "zh-CN", "fr-FR"]) {
    const { api, document } = load({ languages: [tag], language: tag });
    assert.equal(api.locale, "en");
    assert.equal(api.t("Language"), "Language");
    assert.equal(document.documentElement.lang, "en");
    assert.equal(document.documentElement.dir, "ltr");
  }
  assert.equal(load({ languages: null, language: "ar" }).api.locale, "en");
  assert.equal(load({ languages: [], language: "ar" }).api.locale, "en");
});

test("a saved Arabic choice sets document direction, translation and Arabic Intl formatting", () => {
  const { api, document } = load({ saved: "ar", languages: ["en-US"] });
  assert.equal(api.locale, "ar");
  assert.equal(api.direction, "rtl");
  assert.equal(api.intlLocale, "ar");
  assert.equal(document.documentElement.lang, "ar");
  assert.equal(document.documentElement.dir, "rtl");
  assert.match(api.t("Language"), /[\u0600-\u06ff]/);
  assert.match(new Intl.DateTimeFormat(api.intlLocale, { month: "long", timeZone: "UTC" }).format(new Date("2026-01-01T00:00:00Z")), /[\u0600-\u06ff]/);
});

test("explicit English overrides an Arabic browser and invalid or removed saved choices use English", () => {
  const english = load({ saved: "en", languages: ["ar-SA"] }).api;
  assert.equal(english.locale, "en");
  assert.equal(english.intlLocale, "en-US");
  for (const saved of ["tr", "zh-CN", "fr", "AR", "ar-SA", "invalid", "", "__proto__"]) {
    const { api, document } = load({ saved, languages: ["ar"] });
    assert.equal(api.locale, "en");
    assert.equal(document.documentElement.dir, "ltr");
  }
});

test("blocked storage does not prevent English startup or throw when switching", () => {
  const state = load({ saved: "ar", blocked: true, languages: ["ar"] });
  assert.equal(state.api.locale, "en");
  assert.equal(state.document.documentElement.dir, "ltr");
  assert.doesNotThrow(() => state.api.setLocale("ar"));
  assert.deepEqual(state.writes, []);
  assert.equal(state.reloads(), 1);
});

test("switching persists only the new locale key and reloads only for a valid changed choice", () => {
  const state = load();
  for (const next of ["en", "tr", "zh-CN", "fr", "AR", "ar-SA", null, undefined]) state.api.setLocale(next);
  assert.equal(state.reloads(), 0);
  assert.deepEqual(state.writes, []);
  state.api.setLocale("ar");
  assert.deepEqual(state.writes, [["humus.locale", "ar"]]);
  assert.equal(state.reloads(), 1);
  const arabicState = load({ saved: "ar" });
  arabicState.api.setLocale("ar");
  assert.equal(arabicState.reloads(), 0);
  arabicState.api.setLocale("en");
  assert.deepEqual(arabicState.writes, [["humus.locale", "en"]]);
  assert.equal(arabicState.reloads(), 1);
});

test("Arabic interpolation preserves placeholders and prototype-safe English fallback", () => {
  const { api } = load({ saved: "ar" });
  for (const key of ["constructor", "toString", "__proto__"]) assert.equal(api.t(key), key);
  assert.equal(api.t("Unknown {value}", { value: 0 }), "Unknown 0");
  assert.equal(api.t("Unknown {value}", { value: "" }), "Unknown ");
  const key = "{count} tasks";
  assert.equal(api.t(key), arabic[key]);
  assert.equal(api.t(key, { count: 3 }), arabic[key].replace("{count}", "3"));
  assert.equal(api.t(key, Object.create({ count: 3 })), arabic[key]);
  for (const [source, translation] of Object.entries(arabic)) {
    const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
    assert.deepEqual(placeholders(translation), placeholders(source), source);
  }
});

test("prepaint locale boot matches runtime language and direction without consulting the browser", () => {
  for (const saved of [null, "en", "ar", "tr", "zh-CN", "ar-SA", "AR", "__proto__"]) {
    const html = boot(saved);
    const { api } = load({ saved, languages: ["ar"] });
    assert.equal(html.lang, api.locale);
    assert.equal(html.dir, api.direction);
  }
  assert.deepEqual(boot("ar", true), { lang: "en", dir: "ltr" });
});
