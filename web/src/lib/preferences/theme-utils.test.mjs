import assert from "node:assert/strict";
import test from "node:test";

import { PREFERENCE_DEFAULTS } from "./preferences-config.ts";
import { applyThemeMode } from "./theme-utils.ts";

test("dark is the default appearance", () => {
  assert.equal(PREFERENCE_DEFAULTS.theme_mode, "dark");
});

function withThemeDocument(run) {
  const previous = new Map(
    ["document", "window", "requestAnimationFrame"].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );
  const attributes = new Map();
  const classes = new Set();
  const root = {
    classList: {
      add(value) {
        classes.add(value);
      },
      remove(value) {
        classes.delete(value);
      },
      toggle(value, enabled) {
        if (enabled) classes.add(value);
        else classes.delete(value);
        return enabled;
      },
      contains(value) {
        return classes.has(value);
      },
    },
    style: {},
    setAttribute(name, value) {
      attributes.set(name, value);
    },
    getAttribute(name) {
      return attributes.get(name) ?? null;
    },
  };

  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { documentElement: root },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: new Proxy({}, {
      get(_target, property) {
        if (property === "matchMedia") throw new Error("OS theme preference must not be queried");
        return undefined;
      },
    }),
  });
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    configurable: true,
    value: (callback) => callback(),
  });

  try {
    run(root, classes, attributes);
  } finally {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

test("explicit light and dark modes apply their matching appearance", () => {
  withThemeDocument((root, classes, attributes) => {
    assert.equal(applyThemeMode("light"), "light");
    assert.equal(attributes.get("data-theme-mode"), "light");
    assert.equal(root.style.colorScheme, "light");
    assert.equal(classes.has("dark"), false);

    assert.equal(applyThemeMode("dark"), "dark");
    assert.equal(attributes.get("data-theme-mode"), "dark");
    assert.equal(root.style.colorScheme, "dark");
    assert.equal(classes.has("dark"), true);
  });
});

test("legacy system and invalid modes fall back to dark without OS listeners", () => {
  withThemeDocument((root, classes, attributes) => {
    assert.equal(applyThemeMode("system"), "dark");
    assert.equal(attributes.get("data-theme-mode"), "dark");
    assert.equal(root.style.colorScheme, "dark");
    assert.equal(classes.has("dark"), true);

    assert.equal(applyThemeMode("invalid"), "dark");
  });
});
