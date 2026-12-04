/** Apply the saved explicit locale before paint without browser-language detection. */
export function LocaleBootScript() {
  const code = `
(function () {
  var locale = "en";
  try {
    var saved = window.localStorage.getItem("humus.locale");
    if (saved === "en" || saved === "ar") locale = saved;
  } catch {}
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
})();
`;

  /* biome-ignore lint/security/noDangerouslySetInnerHtml: required for pre-hydration locale boot script */
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
