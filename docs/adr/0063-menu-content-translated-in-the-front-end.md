# ADR-0063: Menu content translated in the front end

- Status: accepted
- Date: 2026-12-22

## Context

The SPA is bilingual (EN/PT), but the menu data the API serves (product names and
descriptions, categories, allergens, pizza sizes, component types) is stored in one language
only. With the site in English, the menu stayed in Portuguese, and the catalogue search (done by
the API on the stored text) found nothing for English words.

## Decision

The front end translates the menu data for display, without changing the domain or the API.

- `frontend/src/shared/i18n/menu-content.js` holds `[pt, en]` pairs; `menuText(text, language)`
  looks the text up from either side and returns the requested language.
- A text with no pair, including one the manager has edited, is shown as the API sent it.
- Allergens use the English terms of Regulation (EU) No 1169/2011, Annex II.
- `useMenuText()` is used only where the text is displayed: the catalogue, its detail, the
  landing page, the order builder, cart, order lines and the pizza queue. Photos, the chilli mark
  and the drink illustration keep reading the API's own text.
- In English the catalogue search runs in the browser (`matchesMenuSearch`) on every known
  version of the name and description; in Portuguese the API search is used as before.

```mermaid
flowchart LR
  API[API: menu text, one language] --> V{Displayed?}
  V -- no: photo, chilli, drink art --> O[API text]
  V -- yes --> L{Pair in menu-content.js?}
  L -- yes --> T[Text in the site language]
  L -- no / edited by the manager --> O
```

## Consequences

- No migration and no API change; the 84 products of the menu seed are covered (a test checks it).
- New or renamed products show their stored text in both languages until a pair is added.
- Alternative not taken: per-language fields in the back end (`name: { pt, en }` or a
  translations collection). It needs a domain and schema change, a data migration, API and
  OpenAPI changes, manager forms with one field per language and a language-aware search. It is
  the right step if the manager must edit the translations.
