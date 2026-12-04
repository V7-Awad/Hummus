# UI localization

English source text is the translation key. `t(key, vars)` is shared by React
components, module constants, toasts and non-React helpers; missing keys fall back
to English. Keep keys, `{name}` placeholders, HTML formatting tags, Go template
actions and literal command/API examples intact when adding translations.

Only English (`en`, the default) and Arabic (`ar`) are supported. The Preferences
language control renders `LOCALES` directly. A saved `humus.locale` value of `en`
or `ar` selects that language; browser language settings never change the default.
Invalid saved values and unavailable storage use English. Switching language saves
the preference and reloads the page, following the existing module-level design.

`LocaleBootScript` sets HTML `lang` and `dir` before the body paints. The static
export remains English with `dir="ltr"`; a saved Arabic choice sets `lang="ar"`
and `dir="rtl"`. The client direction provider also configures native Radix
components, and the sidebar uses a right-side sheet on mobile in Arabic. Code,
terminals, URLs and monospaced technical values retain left-to-right direction.
Date and number formatting uses `intlLocale` (`en-US` or `ar`).

Run `npm run test:i18n` and `npm run build:static` from `web/`. The dictionary
checker permits only the Arabic dictionary, requires coverage of literal call
sites, and validates placeholders in every entry. Runtime tests exercise
English defaulting, saved choices, blocked storage, document direction, Arabic
Intl formatting, English fallback and prototype-safe lookups.

Only interface text is localized; backend data, user content, model responses,
protocol identifiers and tool output are not rewritten.
