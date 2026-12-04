import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const modules = new Map(
  ["src/lib/auth.ts", "src/lib/api.ts", "src/proxy.ts"].map((file) => [
    file,
    ts.transpileModule(fs.readFileSync(path.join(web, file), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
  ]),
);

function setup(env = {}) {
  const storage = new Map();
  const cookies = new Map();
  const requests = [];
  const downloads = [];
  const location = { href: "/function/tasks", protocol: "https:", hostname: "humus.example.com" };
  let response = { status: 200, ok: true, json: async () => ({ ok: true }) };
  const document = {
    get cookie() {
      return Array.from(cookies, ([key, value]) => `${key}=${value}`).join("; ");
    },
    set cookie(value) {
      const [pair, ...attributes] = value.split(";");
      const separator = pair.indexOf("=");
      const key = pair.slice(0, separator);
      if (attributes.some((attribute) => attribute.trim() === "max-age=0")) cookies.delete(key);
      else cookies.set(key, pair.slice(separator + 1));
    },
    createElement(tag) {
      assert.equal(tag, "a");
      return {
        click() {
          downloads.push({ href: this.href, filename: this.download });
        },
        remove() {},
      };
    },
    body: { appendChild() {} },
  };
  class BrowserURL extends URL {
    static createObjectURL() {
      return "blob:har-export";
    }
    static revokeObjectURL() {}
  }
  const globals = {
    Error,
    URL: BrowserURL,
    URLSearchParams,
    process: { env: { NODE_ENV: "production", ...env } },
    window: { location },
    document,
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    fetch: async (url, init) => {
      requests.push({ url, init });
      return response;
    },
    require(name) {
      if (name === "@/lib/mock/enabled") return { MOCK: false };
      if (name === "@/lib/mock/handler") return { mockHandle: () => assert.fail("unexpected mock request") };
      if (name === "@/i18n") return { t: (key) => key };
      if (name === "next/server") {
        return {
          NextResponse: {
            next: () => ({ kind: "next" }),
            redirect: (url) => ({ kind: "redirect", url: url.href }),
          },
        };
      }
      throw new Error("Unexpected import: " + name);
    },
  };
  const exports = {};
  for (const [file, output] of modules) {
    const moduleExports = {};
    vm.runInNewContext(output, { ...globals, exports: moduleExports }, { filename: file });
    Object.assign(exports, moduleExports);
  }
  return {
    ...exports,
    storage,
    document,
    location,
    requests,
    downloads,
    respond(value) {
      response = value;
    },
    request(pathname) {
      return {
        nextUrl: { pathname },
        url: `https://humus.example.com${pathname}`,
        cookies: {
          get(key) {
            const value = cookies.get(key);
            return value === undefined ? undefined : { value: decodeURIComponent(value) };
          },
        },
      };
    },
  };
}

test("a saved Humus session authorizes requests and the route guard, then clears both stores", async () => {
  const s = setup();
  s.auth.setToken("session+token=value");
  assert.equal(s.storage.get("humus_token"), "session+token=value");
  assert.equal(s.auth.getToken(), "session+token=value");
  assert.equal(s.document.cookie, "humus_token=session%2Btoken%3Dvalue");
  assert.equal(s.proxy(s.request("/function/tasks")).kind, "next");
  assert.equal(s.proxy(s.request("/login")).url, "https://humus.example.com/function/tasks");
  await s.http("/tasks");
  assert.equal(s.requests[0].init.headers.Authorization, "Bearer session+token=value");
  s.auth.clearToken();
  assert.equal(s.auth.getToken(), null);
  assert.equal(s.document.cookie, "");
  assert.equal(s.proxy(s.request("/function/tasks")).url, "https://humus.example.com/login");
});

test("same-origin streams rely on the session cookie while cross-origin streams encode its token", () => {
  const sameOrigin = setup();
  sameOrigin.auth.setToken("stream+token=value");
  assert.equal(sameOrigin.sseUrl("/api/events?task=42"), "/api/events?task=42");
  const crossOrigin = setup({ NEXT_PUBLIC_SSE_BASE: "https://stream.example.com" });
  crossOrigin.auth.setToken("stream+token=value");
  assert.equal(
    crossOrigin.sseUrl("/api/events?task=42"),
    "https://stream.example.com/api/events?task=42&token=stream%2Btoken%3Dvalue",
  );
});

for (const endpoint of ["request", "HAR export"]) {
  test(`${endpoint}: an unauthorized response clears the Humus session and redirects to login`, async () => {
    const s = setup();
    s.auth.setToken("expired-session");
    s.respond({ status: 401, ok: false });
    await assert.rejects(endpoint === "request" ? s.http("/tasks") : s.api.trafficExportHAR(), /Unauthorized/);
    assert.equal(s.auth.getToken(), null);
    assert.equal(s.document.cookie, "");
    assert.equal(s.location.href, "/login");
  });
}

test("HAR exports preserve Humus response metadata and the branded download filename", async () => {
  const s = setup();
  s.auth.setToken("har-session");
  s.respond({
    status: 200,
    ok: true,
    blob: async () => new Blob(["{}"]),
    headers: new Headers({
      "X-HUMUS-HAR-Exported": "5",
      "X-HUMUS-HAR-Matched": "8",
      "X-HUMUS-HAR-Truncated": "true",
      "X-HUMUS-HAR-Truncated-Reason": "size_limit",
    }),
  });
  const result = await s.api.trafficExportHAR({ host: "target.example.com" });
  assert.equal(s.requests[0].url, "/api/traffic/export/har?host=target.example.com");
  assert.equal(s.requests[0].init.headers.Authorization, "Bearer har-session");
  assert.equal(result.exported, 5);
  assert.equal(result.matched, 8);
  assert.equal(result.truncated, true);
  assert.equal(result.truncatedReason, "size_limit");
  assert.deepEqual(s.downloads, [{ href: "blob:har-export", filename: "humus-traffic.har" }]);
});
