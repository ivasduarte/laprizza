# Evolution of the Solution

**LaPrizza – Integrated Restaurant Management System**

| | |
|---|---|
| **User Story** | [ENG06 – Evolution of the Solution (#433)](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/433) |
| **Course** | Integrative Project, 5th semester, Informatics Engineering, ISEP, 2026/27 |
| **Team** | 3DI-01 |
| **Date** | 22 December 2026 |
| **Branch** | `fix/website-improvements` |
| **Editable source** | `docs/evolution-of-the-solution/report.md` |

## 1. Introduction

### 1.1 Purpose

This report documents how LaPrizza changed between the versions reviewed at the end of Sprints 1 and 2 and the version prepared for the final delivery. For each change it states the problem that existed, the strategies considered, the solution adopted, the difficulties met during implementation, the tests affected, and the commit in which the change can be inspected.

The changes fall into two groups, which are kept apart throughout the document:

1. **Corrections that answer review feedback** (Section 3), each identified by a code from R01 to R16.
2. **Further improvements beyond the feedback** (Section 4), each identified by a code from I01 to I17.

### 1.2 Summary of results

| Indicator | Reviewed version (21 Nov) | Before the second improvement pass (13 Dec) | Final version (22 Dec) |
|---|---|---|---|
| Front-end unit tests (passed / total) | 291 / 291 | 416 / 417 | **526 / 526** |
| Back-end unit tests (passed / total) | 1041 / 1041 | 1228 / 1228 | **1608 / 1608** |
| Automated accessibility runs with violations (axe-core) | not measured | 3 of 75 | **0 of 75** |
| Pages that overflow horizontally at 320 px | not measured | 1 | **0** |
| Pages with a control without a visible focus ring | not measured | 1 | **0** |

The test totals also include features delivered by the team in the same period, such as orders (BCK12) and preparation scheduling (AI07). They measure the regression safety of the product and not only the effect of the corrections described here. Section 5.2 lists the test files that belong to the changes described here.

### 1.3 Sources of evidence

| Evidence | Source |
|---|---|
| Review feedback | [Sprint 1 retrospective](../management/sprint-1-retrospective.md); [ADR-0055](../adr/0055-ui-consistency-and-input-validation-after-the-sprint-2-review.md), written after the Sprint 2 client review; [ADR-0057](../adr/0057-external-identity-model-and-account-resolution.md) and its revisions; [kitchen configuration documentation](../flows/kitchen-configuration/README.md); commit messages that cite feedback |
| Code before and after | Generated from the output of `git show` for the cited commit. The path and the commit are printed on each image, and `^` denotes the parent commit |
| Interface before and after | Screenshots of the versions listed in Section 2, built from their own source code |
| Tests | `node --test` executed on each of those versions |
| Decisions | Architecture Decision Records and the development log of the improvement programme |

**Strategies considered** are listed only when an ADR, the retrospective or the development log records the alternatives. In the other cases the text presents the **rationale** of the adopted solution and does not claim that a formal comparison of alternatives took place.

All interface screenshots were taken with a **simulated API** that returns the same data to every version: the restaurant menu of `backend/seed/menu.json` and fictitious accounts, orders and stock. Differences between two images therefore result from the code and not from the data. The shared database was neither read nor modified to produce this report.

### 1.4 Limits of the traceability

- The repository contains no minutes of the Sprint 1 and Sprint 2 reviews. The feedback listed in Section 3 is what the team recorded in the documents above. Feedback given only orally must be added by the team.
- The recorded feedback concerns the web application, the API, 3D visualisation and authentication. **No written review feedback was found in the repository for the Prolog, systems administration or data protection work.** Corrections in those areas that the team identified by itself are listed in Section 3.9.
- Issue numbers come from the commit messages. The text of the issues was not consulted.

## 2. Baseline versions and method

### 2.1 Versions compared

| Label | Commit | Date | Why it was chosen |
|---|---|---|---|
| Reviewed version | [`bdf46d9`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/bdf46d9) | 21 Nov 2026 | Last commit before the corrections that followed the Sprint 2 client review |
| Before the kitchen correction | [`3d0938e`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/3d0938e) | 4 Dec 2026 | Last commit before the floor plan and walls |
| Before the first improvement pass | [`28e48db`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/28e48db) | 6 Dec 2026 | Last commit before issues #512 to #516 |
| Before the second improvement pass | [`5ce8f37`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/5ce8f37) | 13 Dec 2026 | Interface state immediately before issues #517 to #527 |
| Final version | [`476b805`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/476b805) | 22 Dec 2026 | Version described in this report |

The tags `sprint-1-submission` (`7faf143`, 25 October) and `sprint-2-submission` (`02551bc`, 22 November) mark the deliveries. The first corrections from the Sprint 2 review were already part of the second tag; for this reason the baseline is the commit that precedes them.

```mermaid
timeline
    title Evolution of the solution
    25 Oct : Sprint 1 delivery (7faf143)
    21 Nov : Corrections after the Sprint 2 client review (ab8f0fc, fdd91f4)
    22 Nov : Sprint 2 delivery (02551bc)
    1 Dec : Self-registration and optional phone (c92c103)
    4 Dec : Kitchen floor plan and walls (6c65ad8)
    7 to 10 Dec : First improvement pass (issues 512 to 516)
    18 to 22 Dec : Second improvement pass (issues 517 to 527)
```

### 2.2 Correction process

```mermaid
flowchart TD
    A[Feedback or observed problem, recorded as a backlog item] --> B[Reproduce the problem]
    B --> D{Business rule?}
    D -- yes --> E[Decision and ADR]
    D -- no --> F[Implementation and unit tests]
    E --> F
    F --> G[Full test suites and browser check: light, dark, mobile]
    G --> H{Regression?}
    H -- yes --> B
    H -- no --> I[Commit linked to the item]
```

Two rules guided every change:

- **The back end remains the authority.** A validation shown by the interface is also enforced by the API.
- **Unit tests use mocks and the Node.js test runner only** (`node:test`, [ADR-0033](../adr/0033-mock-based-unit-testing.md)).

## 3. Corrections that answer review feedback

### 3.1 Traceability matrix

| ID | Source | Area | Problem reported | Correction | Evidence | Backlog |
|---|---|---|---|---|---|---|
| R01 | Sprint 1, client clarification | Authentication | Customers could not register by themselves | Public sign-up with e-mail and activation link | [`c92c103`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/c92c103), §3.2 | AA06, AA07, [PR #480](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/pull/480) |
| R02 | Sprint 1 retrospective | Process | Pull requests accumulated and testing tasks were too large | Review within 24 hours; smaller testing tasks | Process rule, see §3.2 | – |
| R03 | Sprint 2 client review | Web | Several fonts | One application typeface | [`fdd91f4`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/fdd91f4), ADR-0055 D1 | WEB02 |
| R04 | Sprint 2 client review | Web | Layout grew when data arrived | Placeholders that reserve space; menu behind ☰ | [`fdd91f4`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/fdd91f4), D2 | WEB02 |
| R05 | Sprint 2 client review | Web | Deep pages without a way back | Breadcrumb trail | [`fdd91f4`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/fdd91f4), D3, §3.3 | WEB02 |
| R06 | Sprint 2 client review | Web, API | Vague error messages | Messages that repeat the rule; no internal details in 5xx | [`ab8f0fc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/ab8f0fc), D4, §3.4 | WEB04 |
| R07 | Sprint 2 client review | Web, API | Stock changed only by increments | Physical count (`set`) | [`ab8f0fc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/ab8f0fc), D5, §3.5 | WEB04 |
| R08 | Sprint 2 client review | Web, API | No sanity check on very large quantities | Limit of 100 000 and confirmation from 1 000 | [`ab8f0fc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/ab8f0fc), D5, §3.5 | WEB04 |
| R09 | Sprint 2 client review | Web, API | Names with digits or symbols | Name patterns and field limits | [`ab8f0fc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/ab8f0fc), D6, §3.6 | WEB04 |
| R10 | Sprint 2 client review | 3D, API | Objects outside the kitchen | Position and size checks | [`ab8f0fc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/ab8f0fc), D7, §3.7 | VIS04 |
| R11 | Sprint 2 client review | 3D, API | Objects without textures | Textured material is mandatory | [`ab8f0fc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/ab8f0fc), D7, §3.7 | VIS04 |
| R12 | Sprint 2 client review | Web | JSON errors without a line | Editor with line numbers and highlighted errors | [`fdd91f4`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/fdd91f4), D8, §3.7 | WEB04 |
| R13 | Professor feedback on the kitchen | Web, 3D | Kitchens had to be written in JSON | Visual 2D floor plan, walls and viewer tools | [`6c65ad8`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/6c65ad8), §3.7 | WEB06, [PR #500](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/pull/500) |
| R14 | Client clarification | Authentication | First external login did not open a session | Verified external login creates an active account | [`ab8f0fc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/ab8f0fc), ADR-0057, §3.8 | AA02, AA07 |
| R15 | Feedback recorded in ADR-0057 | Authentication | Phone number demanded at login | Phone asked only with the customer data | [`c92c103`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/c92c103), §3.8 | AA02, [PR #480](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/pull/480) |
| R16 | Supervising professor | Web | AI-generated images were not identified | Notice in the footer | [`b328492`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/b328492), §3.8 | [#524](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/524) |

Decision D9 of ADR-0055 was a verification: every write action of every page is displayed only with the corresponding permission. It confirmed the expected behaviour of WEB03.

### 3.2 R01 and R02 – Sprint 1

**Problem.** The rule for autonomous customer registration was confirmed very close to the end of Sprint 1. Accounts could be created only by staff.

**Strategies considered.**
- *Implement it before the delivery.* Rejected: the code freeze was in effect and the change affected authentication.
- *Move it to the following sprint.* Adopted and recorded in the retrospective.

**Solution.** `POST /auth/register` receives only an e-mail address. The account is created inactive with the role `CUSTOMER`, and the owner chooses the password through the activation link already used by AA06 and AA07. The endpoint always answers `202` with the same body, so that it does not reveal whether an address is already registered.

**Deviation from the original action item.** The retrospective foresaw the simultaneous creation of the `User` and the `Customer`. In the implemented solution the `Customer` record is created when the person fills in *My data*, because that is when the contact data become necessary (see R15). This deviation should be mentioned in the presentation.

**Tests.** `api.auth.test.js`, `auth.controller.test.js`, `users.service.test.js` (+91 lines) and the flow `activation-test-flow.http` (+127 lines).

**R02** is a process rule. The repository does not contain data that prove compliance with the 24-hour limit, and none is claimed here.

### 3.3 R03 to R05 – Consistent layout and navigation

**Problem.** Screens used different fonts, the page moved when data arrived, and a form opened from a list had no path back other than the browser button.

**Rationale.** ADR-0055 excluded new dependencies. The breadcrumb trail is therefore derived from two existing sources, the feature registry and the URL parameters (`id`, `mode`), instead of being declared on each page.

**Solution.** `breadcrumbTrail` produces *Home › Section › Page › Detail › Edit*. `Loading` reserves 60 % of the viewport height for a page and 16 rem for a region.

![Figure 1. R05: products page in the reviewed version, without a path back, and in the final version, with the breadcrumb trail and the sidebar added later (I08).](images/site/deep-page.jpg)

*Figure 1. R05: products page in the reviewed version, without a path back, and in the final version, with the breadcrumb trail and the sidebar added later (I08).*

**Tests.** `navigation.test.js` (+115 lines), which covers the trail for lists, details, forms and pages without permission.

### 3.4 R06 – Error messages

**Problem.** Messages did not say how to correct the input, and the error handler returned the `details` of an error whatever its status. An internal failure could therefore expose internal data.

**Solution.** Client errors keep their details; server errors never include them. Password errors repeat the password policy.

![Figure 2. R06: the error handler returns details only for client errors.](images/code/error-handler.png)

*Figure 2. R06: the error handler returns details only for client errors.*

**Tests.** `error-handler.test.js` (+15 lines) checks that a 5xx answer contains no `details`.

### 3.5 R07 and R08 – Stock control

**Problem.** After a physical count, the employee had to calculate the difference to the recorded quantity and register it as an entry or an exit. In addition, any quantity was accepted: a typing error such as 5000 instead of 50 was stored without a warning.

**Rationale.** ADR-0055 distinguishes two situations. A result outside 0 to 100 000 is never a real stock level and is always refused by the domain. A movement of 1 000 units or more is unusual but possible; it is accepted after the user confirms it in the interface.

**Solution.** The rule moved from the application service to the domain function `nextStockQuantity`, which receives the current quantity, the amount and the operation (`increase`, `decrease` or `set`) and returns the new quantity or an error with a stable code.

![Figure 3. R07 and R08: the service no longer contains the arithmetic; the rule and its error codes belong to the domain.](images/code/stock-domain.png)

*Figure 3. R07 and R08: the service no longer contains the arithmetic; the rule and its error codes belong to the domain.*

![Figure 4. R08: the form displays unusual movements for confirmation before they are sent.](images/code/stock-form.png)

*Figure 4. R08: the form displays unusual movements for confirmation before they are sent.*

![Figure 5. R07 and R08: before, an entry of 5000 units was recorded immediately; after, the new "Stock count" operation shows the previous and the new quantity and asks for confirmation.](images/site/stock-adjust.jpg)

*Figure 5. R07 and R08: before, an entry of 5000 units was recorded immediately; after, the new "Stock count" operation shows the previous and the new quantity and asks for confirmation.*

**Tests.** `stock.domain.test.js` (+36), `stock.service.test.js` (+24) and the new `stock-rules.test.js` (76 lines) in the front end.

### 3.6 R09 – Names and field limits

**Problem.** A person could be registered with a name such as `1234` or `@@@`.

**Rationale.** The pattern uses Unicode letter classes, because a pattern limited to ASCII would refuse valid names such as *João* or *D'Ávila*. One space, apostrophe or hyphen is accepted between words. Place names may also contain dots.

![Figure 6. R09: name patterns added to the domain. The same limits are used by Joi and by the interface.](images/code/names.png)

*Figure 6. R09: name patterns added to the domain. The same limits are used by Joi and by the interface.*

**Tests.** `customers.domain.test.js` (+29) and the new `name-rules.test.js` (48 lines).

### 3.7 R10 to R13 – Kitchen configurations

**Problem.** A kitchen was described only by a JSON text. Objects could be placed outside the room, textures could be missing, and a syntax error produced the generic message *Invalid JSON*. The professor's subsequent feedback on the same page led to the floor plan editor.

**Rationale.** The JSON remains the stored and imported representation ([ADR-0025](../adr/0025-strorage-model-of-kitchen-configurations.md), [ADR-0031](../adr/0031-import-approach.md)). The floor plan was added on top of it: it reads and writes the same text, so that both forms of editing stay synchronised.

**Solution, step 1 (21 November).** The domain verifies positions and sizes in the coordinate system of the kitchen or of the assembly line and reports each violation with its JSON path. The editor converts the path into a line number and highlights it.

![Figure 7. R10: position and size check of every element of a kitchen or assembly line.](images/code/bounds.png)

*Figure 7. R10: position and size check of every element of a kitchen or assembly line.*

![Figure 8. R12: the location of a syntax error is calculated and displayed.](images/code/json-errors.png)

*Figure 8. R12: the location of a syntax error is calculated and displayed.*

![Figure 9. R12: the same missing comma in the reviewed and in the final version.](images/site/json-editor.jpg)

*Figure 9. R12: the same missing comma in the reviewed and in the final version.*

**Solution, step 2 (4 December).** Commit `6c65ad8` (79 files) added the 2D floor plan with a furniture catalogue, drag and drop, rotation, resizing, stacking and zoom; the walls as part of the configuration; brick textures; and viewer tools (mini-map, camera presets, full screen and adaptive quality).

![Figure 10. R13: before, only the JSON text could be edited; after, the kitchen is assembled on a floor plan that stays synchronised with the text.](images/site/floor-plan.jpg)

*Figure 10. R13: before, only the JSON text could be edited; after, the kitchen is assembled on a floor plan that stays synchronised with the text.*

![Figure 11. R11 and R13: 3D view before the walls and the viewer tools, and in the final version.](images/site/kitchen-3d.jpg)

*Figure 11. R11 and R13: 3D view before the walls and the viewer tools, and in the final version.*

**Impasse.** Configurations stored before the new rules did not have textures or walls and became invalid. They continue to be displayed, but must be completed before being saved again, and three migrations (`vis04-line-part-materials`, `web06-kitchen-walls` and `web06-wall-brick-texture`) complete the existing documents.

**Tests.** The kitchen fixtures were rewritten because they had become invalid under the new rules. `kitchen-configuration.domain.test.js` received 53 lines on 21 November and 112 on 4 December. New front-end files: `json-locations.test.js` (79 lines), `kitchen-floor-plan.test.js` (214), `kitchen-floor-plan-stacking.test.js` (162), `kitchen-floor-plan-resize-zoom.test.js` (190) and `visualization3d-viewer.test.js` (361).

### 3.8 R14 to R16 – Authentication and transparency

**R14. External login.** The client clarified that the first login with an external provider should create an active account. `external-auth.service` now creates the account with the role `CUSTOMER` and opens the session when the provider confirms that the e-mail is verified and no other account uses it. MongoDB runs without multi-document transactions in this installation; if the link to the external identity fails, the new account is deleted. Tests: `external-auth.service.test.js` (+62 lines).

**R15. Phone number.** The first solution for the mandatory phone number (21 November) withheld the customer permissions until the number was provided. The feedback was that the phone should be optional at login. The intermediate page, the endpoint `PUT /auth/me/phone` and the field in `Users` were **removed**, and the number is now requested only when the customer creates the customer data. This item illustrates a correction that simplified the solution: the tests of the discarded rule were removed with it (`auth.session-policy.test.js`, 55 changed lines).

**R16. AI-generated images.** The photographs of the menu were generated with artificial intelligence. Following the supervising professor's recommendation, the footer of every page states this in both languages.

![Figure 12. R16: footer before and after. The final version contains the notice about AI-generated images, opening hours, contacts, menu links and the language selector.](images/site/footer.jpg)

*Figure 12. R16: footer before and after. The final version contains the notice about AI-generated images, opening hours, contacts, menu links and the language selector.*

**Tests.** `site-footer.test.js` (4 tests).

### 3.9 Corrections identified by the team

These corrections do not result from written feedback. They are listed because they changed work already presented.

| Area | Problem | Correction | Evidence |
|---|---|---|---|
| Artificial intelligence (AI02, AI04) | Suppliers were compared by the price of the whole offer although offers have different numbers of units | Comparison by `priceEur / stockUnits`; offers without a stated capacity are flagged | [`02551bc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/02551bc), report updated in [`969833c`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/969833c) |
| Systems administration (SYS02) | The API listened on `0.0.0.0:3000` and could be reached without the reverse proxy | API restricted to the loopback interface behind nginx | [Network access restriction](../sys-admin/sprint-2/network-access-restriction/network-access-restriction.md) |
| Systems administration, data protection (GDP01) | HTTP without TLS; access logs with client IP addresses | HTTPS with redirection; log format without IP address or user agent | [`999c9bf`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/999c9bf) |
| Kitchen API (BCK13) | Two service defects found by the end-to-end flows | See I06 | [`f9dec30`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/f9dec30) |

## 4. Further improvements beyond the feedback

### 4.1 Overview

After the review corrections, the team examined the whole application and wrote a list of improvements grouped by theme. Each theme became an issue. None of the items in this section was requested in the recorded review feedback.

| ID | Theme | Issue | Commit |
|---|---|---|---|
| I01 | Global layout, header and zoom | [#512](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/512) | [`695a55a`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/695a55a) |
| I02 | Search bars, forms and filters | [#513](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/513) | [`325eaae`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/325eaae) |
| I03 | Tables, actions and data display | [#514](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/514) | [`4415321`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/4415321) |
| I04 | Profile, home page and shared resources | [#515](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/515) | [`9f6cd00`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/9f6cd00) |
| I05 | Kitchen page and 3D viewer | [#516](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/516) | [`abccbd2`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/abccbd2) |
| I06 | Language consistency, demonstration data and service defects | [#517](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/517) | [`f9dec30`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/f9dec30) |
| I07 | Surfaces, contrast and active states | [#518](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/518), [#519](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/519) | [`b0f7ba4`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/b0f7ba4), [`eb09a2f`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/eb09a2f) |
| I08 | Navigation and workflow | [#521](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/521) | [`5e1bf5c`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/5e1bf5c) |
| I09 | Public area and ordering flow | [#520](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/520) | [`242bf2f`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/242bf2f) |
| I10 | Self-service of contact data | [#520](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/520), [#521](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/521) | [`5e1bf5c`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/5e1bf5c) |
| I11 | Brand, photography and typography | [#523](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/523) | [`a4dbc2d`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/a4dbc2d) |
| I12 | Real menu, prices per size and translation | [#523](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/523) | [`a4dbc2d`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/a4dbc2d) |
| I13 | Landing page and menu cards | [#524](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/524), [#525](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/525) | [`b328492`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/b328492), [`c77eec2`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/c77eec2) |
| I14 | Keyboard, zoom and screen readers | [#527](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/527) | [`205fe53`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/205fe53) |
| I15 | Accessibility options | [#526](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/526) | [`101b4d0`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/101b4d0) |
| I16 | Operations dashboard, station inspection and error pages | [#522](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/issues/522) | [`3e3461c`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/3e3461c) |
| I17 | Pizza quiz | none (outside the backlog) | [`476b805`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/476b805) |

### 4.2 First improvement pass (I01 to I05)

**I01. Layout and header.** The footer displayed the technical text *Backend: OK* to every visitor, pages had different maximum widths, and the active controls of the header used different colours. The status text was removed, the widths were unified in one token (1320 px) and the active state received a single treatment.

**I02. Search and filters.** The creation button was in the page header, away from the search. It moved to the search row through an `action` property of the shared `SearchBar`, which updated seven pages with the same change.

**I03. Tables and actions.** This item contains the most visible interface defect found by the team. The *Delete* buttons of the shared resources and users pages were **blank red rectangles**.

*Cause.* Two style rules were combined: the page set a red background and the global rule `button.danger` set red text. The label existed in the document but could not be seen.

*Solution.* The page rule now also sets the text colour.

![Figure 13. I03: one missing declaration made the label of the destructive buttons invisible.](images/code/danger.png)

*Figure 13. I03: one missing declaration made the label of the destructive buttons invisible.*

![Figure 14. I03 and I04: shared resources with blank destructive buttons, and in the final version with labels, aligned columns and the data protection warning above the list.](images/site/shared-resources.jpg)

*Figure 14. I03 and I04: shared resources with blank destructive buttons, and in the final version with labels, aligned columns and the data protection warning above the list.*

On the stock page, each row had four buttons of equal weight and nothing distinguished a product without stock. The two frequent actions remained visible, the others moved to a *More* control, and rows with zero or low stock are marked with colour, icon and text.

![Figure 15. I03: stock level of each row, with a text label besides the colour.](images/code/stock-row.png)

*Figure 15. I03: stock level of each row, with a text label besides the colour.*

![Figure 16. I03: stock page before and after.](images/site/stock-list.jpg)

*Figure 16. I03: stock page before and after.*

*Regression introduced and corrected.* The new price column of the products table used the key `products.col.price`, which did not exist in the translation files. The interface displayed the key itself and one unit test failed. The defect remained in the branch from 9 to 22 December, when it was corrected in `5e1bf5c`. It is visible in the *before* image below and in the test totals of Section 5.

![Figure 17. I03 and I08: products table with the untranslated column header, and in the final version with the header corrected, the status switch and pagination.](images/site/products-list.jpg)

*Figure 17. I03 and I08: products table with the untranslated column header, and in the final version with the header corrected, the status switch and pagination.*

**I04. Profile.** Missing parts of an address produced empty lines. Only the existing parts are now displayed.

![Figure 18. I04: address assembled from the existing parts.](images/code/address.png)

*Figure 18. I04: address assembled from the existing parts.*

**I05. 3D viewer.** The lighting panel opened by default and covered the canvas. It now starts hidden and is opened from the toolbar. It is hidden with a style rule and not unmounted, so that the edited values are preserved. A line above the viewer describes the active kitchen: dimensions, number of elements and wall of the assembly line.

![Figure 19. I05: the lighting panel starts hidden.](images/code/lighting.png)

*Figure 19. I05: the lighting panel starts hidden.*

**Tests.** `visualization3d-layout-summary.test.js` (6 tests). The remaining changes of this pass are presentational and have no dedicated unit test.

### 4.3 I06 – Language consistency, demonstration data and service defects

**Problem.** With the interface in English, demonstration data appeared in Portuguese and with the prefix `[Demo]`, and products appeared without allergens. The end-to-end flows of the API also failed on the shared database.

The investigation of the flows separated defects of the tests from defects of the product:

| Observed failure | Cause | Type |
|---|---|---|
| Kitchen flow: 11 errors | Wrong route (`/categories`) and undefined variables | Test |
| Any kitchen with size rules was refused with status 400 | `String(document)` compared with an identifier | **Service** |
| `recordedBy` always `null` in availability changes | The controller read `req.user.id`; the session exposes `userId` | **Service** |
| Component types: 409 at random | Random assembly order collided with one of the 505 active types of the shared database | Test |
| Orders: 409 at random | Random table marker already occupied | Test |

![Figure 20. I06: the reference can arrive as an identifier or as a populated document. The text of the document is not the identifier.](images/code/refid.png)

*Figure 20. I06: the reference can arrive as an identifier or as a populated document. The text of the document is not the identifier.*

![Figure 21. I06: the author of an availability change was never recorded.](images/code/actor.png)

*Figure 21. I06: the author of an availability change was never recorded.*

**Why the unit tests did not detect the defect.** The mock returned the component type as a text identifier, while the real repository returns a populated document. The mock did not reproduce the contract of the repository. A case with a populated document was added to the service tests, and the recorded author is now verified in the controller tests (27 and 45 new lines).

**Impasse.** The first complete run had 22 failures in 1326 requests because the mail server used by the activation flows was not running. A later run had 15 failures, caused by the collisions described above: the shared database keeps the records of previous executions, and a random value can already be in use. The flows were changed to read the values in use first and to choose a free one. The run then finished with **1330 of 1330 requests successful** (18 December).

![Figure 22. I06: the order flow chooses a free table marker instead of a random one.](images/code/flow.png)

*Figure 22. I06: the order flow chooses a free table marker instead of a random one.*

### 4.4 I07 – Surfaces, contrast and active states

**Problem.** In the dark theme the cards and the page had almost the same brown and were separated only by thin borders. The text was close to pure white. In the header, the theme button was permanently highlighted in the dark theme, next to the selected language, and the current page was displayed in red, the colour of the primary actions.

**Rationale.** The improvement list suggested new token names (`--bg-page`, `--bg-surface` and others). The suggested values were assigned to the names already used by the application, so that every page inherited the new palette without changes to its style sheet and no colour received two names.

![Figure 23. I07: palette of the dark theme. The surfaces become progressively lighter from the page to the elevated card.](images/code/tokens.png)

*Figure 23. I07: palette of the dark theme. The surfaces become progressively lighter from the page to the elevated card.*

![Figure 24. I07, with I08 and I16: home page of the staff in the dark theme.](images/site/surfaces-dark.jpg)

*Figure 24. I07, with I08 and I16: home page of the staff in the dark theme.*

The active state now has one token, `--color-active-bg`. The theme button keeps a neutral surface because it represents a persistent preference and not a selection; its state continues to be announced through `aria-pressed`.

![Figure 25. I07: the current page uses the same active treatment as the other controls. Red is reserved for primary actions.](images/code/header-active.png)

*Figure 25. I07: the current page uses the same active treatment as the other controls. Red is reserved for primary actions.*

![Figure 26. I01, I07 and I08: header in the light theme before the first pass, in the dark theme before the second pass, and in the final version.](images/site/header.jpg)

*Figure 26. I01, I07 and I08: header in the light theme before the first pass, in the dark theme before the second pass, and in the final version.*

**Measurements at the time of the change.**

| Element | Contrast ratio | Minimum (WCAG 2.2 AA) |
|---|---|---|
| Headings, dark theme | 14.5:1 | 4.5:1 |
| Secondary text, dark theme | 8.3:1 | 4.5:1 |
| Hero subtitle, light theme | 6.6:1 | 4.5:1 |
| White on the primary red, dark theme | 6.5:1 | 4.5:1 |
| Active control, light / dark | 9.6:1 / 9.3:1 | 4.5:1 |

**Unresolved at this stage.** The suggested golden border reached only 1.9:1 against the dark surface. The value was kept, recorded as a limitation, and corrected in I15.

**Tests.** `theme-store.test.js` was updated with the new browser colour of the dark theme.

### 4.5 I08 – Navigation and workflow

**Problem.** Changing module required returning to the home page or opening the menu. Searches required a click, long lists had no pagination, and changing the status of a product required opening its page.

**Solution.**

- **Navigation by permission.** Staff receive a persistent sidebar grouped by domain; guests and customers receive a top bar. The decision uses the permissions of the session and never the names of the roles, in accordance with [ADR-0054](../adr/0054-permission-driven-navigation-in-the-web-application.md).
- **Command palette** (Ctrl+K or Cmd+K) for pages, products, customers and kitchen layouts. It loads only the lists that the user may read.
- **Live search** with a delay of 300 ms and **pagination** of 15 rows on eight pages. Both are kept in the URL.
- **Status switch** in the tables of pizza sizes and products, with confirmation before deactivation.

![Figure 27. I08: live search. The history entry is replaced, so that the Back button does not repeat every keystroke.](images/code/search.png)

*Figure 27. I08: live search. The history entry is replaced, so that the Back button does not repeat every keystroke.*

![Figure 28. I08: command palette and confirmation dialog of the inline status switch.](images/site/palette-confirm.jpg)

*Figure 28. I08: command palette and confirmation dialog of the inline status switch.*

**Impasses.**

- *Interference with typing.* A live search returns the trimmed text through the URL, which would remove the final space while the user is still typing. The field is updated from outside only when the difference is more than surrounding spaces.
- *Categories have no inactive state.* In the back end, removing a category is a logical deletion that cannot be undone. A switch would promise an operation that does not exist; it was therefore not added.

**Tests.** `navigation-ux.test.js` (15 tests).

### 4.6 I09 and I10 – Public area, ordering flow and self-service

**Problem.** A visitor without a session saw a banner with the text *Restaurant information system* and three links. The catalogue had no images and no way to exclude allergens. Personalising a pizza opened a long list inside a narrow card. Customers could not change their own telephone number or address.

**Solution for ordering (I09).** The list was replaced by a builder with one step for each type of component and a review step. It displays the estimated price, the accumulated allergens and an assembly preview; new allergens are announced to screen readers. The cart became a side panel. The catalogue received a filter that hides products containing the chosen allergens, stored in the URL (`?exclude=`).

![Figure 29. I09: personalisation before, inside the card, and after, in steps.](images/site/builder.jpg)

*Figure 29. I09: personalisation before, inside the card, and after, in steps.*

![Figure 30. I09: ordering page before, and in the final version with photographs and the side cart.](images/site/cart.jpg)

*Figure 30. I09: ordering page before, and in the final version with photographs and the side cart.*

The price displayed is an estimate. The order continues to be validated and priced by the back end.

**Solution for contact data (I10).** *Impasse:* the item required a new business operation, because only staff could change these data. The interface work was delivered without it, and the endpoint was created only after the change of rule had been approved.

- `PATCH /customers/me` accepts only the telephone number and the address. Other fields are refused with status 400.
- The identifier of the customer comes from the session. A request cannot refer to another customer, which prevents insecure direct object references.

![Figure 31. I10: update of the customer's own contact data. The customer is identified only by the session.](images/code/updateme.png)

*Figure 31. I10: update of the customer's own contact data. The customer is identified only by the session.*

![Figure 32. I10: My data was read-only; the customer can now edit the telephone number and the address.](images/site/my-data.jpg)

*Figure 32. I10: My data was read-only; the customer can now edit the telephone number and the address.*

**Tests.** `customer-flow.test.js` (18 tests in the final version) and five tests in `customers.service.test.js`: only the two fields are written; a partial update does not affect the other field; 404 without a linked active customer; no write after invalid data; and 409 for a duplicated number. Four requests (6.6 to 6.9) were added to `customers-test-flow.http` but **have not been executed**.

### 4.7 I11 – Brand, photography and typography

**Problem.** The interface used system phrases, no photographs and only the system font.

**Solution.** The public page opens with *Wood-fired artisan pizza, crafted fresh to order*, while the technical description remains on the staff home page. Headings use Fraunces, and text, prices and tables use Source Sans 3. Both are served by the application, without requests to external font services.

![Figure 33. I11: font pairing. This decision replaces the single system font chosen in ADR-0055 (D1).](images/code/type.png)

*Figure 33. I11: font pairing. This decision replaces the single system font chosen in ADR-0055 (D1).*

**Relation with R03.** The client had criticised the use of several fonts. The final version uses two, with fixed roles defined by two tokens. **ADR-0055 (D1) still describes a single system font and should be amended.**

**Impasses.**

- *Photographs did not appear.* They are associated with products by name, because the API has no image field. In the shared database the names had the prefix `[Demo]`. The comparison now ignores bracketed tags, accents, letter case and the volume of drinks.
- *File size.* The first four images had about 10 MB. Converted to WebP, they occupy 340 KB.

**Tests.** `product-photos.test.js` checks the association of names and the existence of every file.

### 4.8 I12 – Real menu, prices per size and translation

**Prices per size.** The restaurant's price list gives each pizza its own price for each size. The existing rule ([ADR-0060](../adr/0060-pizza-price-as-the-sum-of-component-size-prices.md)) calculated the price as the sum of the components.

*Impasse.* The existing rule could not reproduce the list. For 6 of the 18 pizzas the sum differed from the list, from 3.40 € below to 2.20 € above. The multipliers supplied with the list did not reproduce its prices either.

*Strategies considered* ([ADR-0062](../adr/0062-own-size-prices-for-predefined-pizzas.md)):

| Option | Advantage | Disadvantage |
|---|---|---|
| A. Own price per size, with the sum as fallback (**chosen**) | Reproduces the list exactly; no migration | The same recipe can have different prices as a predefined and as a personalised pizza |
| B. Keep the sum and adjust ingredient prices | One pricing rule | Cannot satisfy all pizzas at the same time |

```mermaid
flowchart LR
    A[Order item] --> B{Kind}
    B -- Personalised --> S[Sum of the component prices]
    B -- Predefined --> C{Own price for the size?}
    C -- yes --> O[Own price]
    C -- no --> S
```

![Figure 34. I12: price of an order item. The existing rule remains as fallback.](images/code/price.png)

*Figure 34. I12: price of an order item. The existing rule remains as fallback.*

*Tests.* New cases in `order.domain.test.js`, `order-menu.domain.test.js`, `predefined-pizza.domain.test.js` and `predefined-pizza.service.test.js`.

**Menu data.** A repeatable seed (`seed:menu`) inserts the complete menu: 18 pizzas with their recipes, starters, drinks and desserts. The first execution stopped without writing data because an ingredient named *Mozzarella* already existed; the ingredients of the seed were renamed. The seed has 9 unit tests. Two operations on the shared database followed, both approved beforehand and reversible: 2 916 test products and the three demonstration pizzas were deactivated.

*Side effect.* The four demonstration scenarios of AI01 use those three pizzas and do not find them while they are inactive. Running `npm run seed:ai01-demo` again reactivates them.

**Translation.** The API stores the menu in one language only.

*Strategies considered* ([ADR-0063](../adr/0063-menu-content-translated-in-the-front-end.md)):

- *Fields for each language in the back end.* It is the appropriate solution if managers must edit the translations, but it requires changes to the domain, the schema, the API, the management forms and the search, as well as a data migration.
- *Dictionary in the front end.* **Chosen:** no migration and no change to the API. A text without a translation is displayed as stored.

The names of the allergens follow Annex II of Regulation (EU) No 1169/2011. A test verifies that every product of the seed has a translation.

*Impasse.* During this work a formatting command changed 17 files unrelated to the task. The change was detected in the diff and undone.

### 4.9 I13 – Landing page and menu cards

**Problem.** The public page did not present the restaurant, and the catalogue cards consisted of text only.

**Solution.** The public page displays house favourites, trust indicators and an explanation of the ordering process in three steps. The cards display the photograph, the aligned price, the ingredients as labels and the allergens with icon and text. Skeletons reserve the space while data are loading, and on mobile telephones the main action remains at the bottom of the screen.

![Figure 35. I09, I11 and I13: public page before and after.](images/site/landing.jpg)

*Figure 35. I09, I11 and I13: public page before and after.*

![Figure 36. I11, I12 and I13: catalogue cards before and after, with the same data. In the final version the content follows the language of the interface.](images/site/cards.jpg)

*Figure 36. I11, I12 and I13: catalogue cards before and after, with the same data. In the final version the content follows the language of the interface.*

![Figure 37. I07 and I13: the same cards in the dark theme.](images/site/cards-dark.jpg)

*Figure 37. I07 and I13: the same cards in the dark theme.*

![Figure 38. I13: public page and catalogue on a screen 390 pixels wide, before and after.](images/site/mobile.jpg)

*Figure 38. I13: public page and catalogue on a screen 390 pixels wide, before and after.*

**Decisions.**

- The *Visit us* section repeated the content of the footer and was removed.
- The original list suggested customer reviews. **No reviews were published because none exist**; invented opinions would mislead visitors.

**Tests.** `menu-card-model.test.js` (5 tests), `site-footer.test.js` (4 tests) and new cases in `customer-flow.test.js`.

### 4.10 I14 – Keyboard, zoom and screen readers

**Method.** The automated tool axe-core analysed 25 pages in three configurations (light, dark and 320 px wide, the width equivalent to a zoom of 400 % on a 1280 px screen), a total of 75 runs. For this report, the same script was executed on the version of 13 December and on the final version.

| Check | 13 December | Final version |
|---|---|---|
| Runs with axe-core violations | 3 of 75 (heading order, kitchen page) | **0 of 75** |
| Pages with horizontal overflow at 320 px | 1 (users) | **0** |
| Pages with a control without a visible focus ring | 1 (stock, *More* control) | **0** |

The low number of violations in the earlier version shows that the automated tool detects only part of the problems. The following were found by keyboard navigation and inspection during the implementation:

- **Overflow caused by invisible text.** A label intended for screen readers was positioned relative to the page and not to the table that contained it, which widened the page.

![Figure 39. I14: the scroll container now also contains the visually hidden labels.](images/code/scroll.png)

*Figure 39. I14: the scroll container now also contains the visually hidden labels.*

- **Tables that could not be scrolled with the keyboard.** A shared module makes a container focusable only while its content is wider than the visible area.
- **3D view without keyboard access.** The arrow keys rotate the camera, `+` and `-` zoom, and `0` restores the initial view. With reduced motion active, camera transitions are suppressed.
- **An error in every frame of the 3D view.** Some meshes share an immutable object in which the shadow code tried to store a flag. The processed meshes are now recorded in a `WeakSet`.

![Figure 40. I14: the shadow code no longer writes to objects shared with other components.](images/code/shadow.png)

*Figure 40. I14: the shadow code no longer writes to objects shared with other components.*

**Tests.** `keyboard-a11y.test.js` (7 tests).

### 4.11 I15 – Accessibility options

**Problem.** Some states were distinguished mainly by colour, some borders did not reach the minimum contrast, and the user could not adapt the presentation.

**Solution.** Active and inactive states received a symbol in addition to the word. The borders were corrected. A menu in the header offers text size (100, 115 and 130 %), reading spacing, the Atkinson Hyperlegible font, high contrast and reduced motion. The choices are kept in the browser.

![Figure 41. I15: status with a symbol besides the colour. The empty alternative text prevents the symbol from being read aloud.](images/code/badge.png)

*Figure 41. I15: status with a symbol besides the colour. The empty alternative text prevents the symbol from being read aloud.*

![Figure 42. I15: borders below 3:1 corrected, including the limitation recorded in I07.](images/code/cards.png)

*Figure 42. I15: borders below 3:1 corrected, including the limitation recorded in I07.*

![Figure 43. I15: options menu, and catalogue in the dark theme with high contrast.](images/site/accessibility.jpg)

*Figure 43. I15: options menu, and catalogue in the dark theme with high contrast.*

| Border | Before | After | Minimum |
|---|---|---|---|
| Cards, dark theme | 1.9:1 | at least 3.5:1 | 3:1 |
| Kitchen cards, light / dark theme | 1.3:1 / 1.7:1 | at least 3:1 | 3:1 |

**Impasse.** With one more button, the header did not fit on narrow telephones. Below 416 px the theme selector moves into the options menu.

**Tests.** `a11y-store.test.js` (10 tests).

### 4.12 I16 – Operations dashboard, station inspection and error pages

**Problem.** The staff home page was only a list of links. The details of a kitchen were presented as raw JSON. Selecting an object in the 3D view could appear to have no effect. Empty lists and unknown addresses displayed a single line of text.

**Solution.**

- **Dashboard** with stock alerts, active kitchen, menu items and accounts. Each card requires the permission of the page to which it leads.

![Figure 44. I08 and I16: staff home page before and after.](images/site/staff-home.jpg)

*Figure 44. I08 and I16: staff home page before and after.*

- **Station details.** *Impasse:* the information card already existed, but it could be drawn under the toolbar and be partly hidden. The position is now limited to the visible area, and the card also displays the resources and preparation steps of the station.

![Figure 45. I16: the position of the card is limited to the free area below the toolbar.](images/code/clamp.png)

*Figure 45. I16: the position of the card is limited to the free area below the toolbar.*

![Figure 46. I16: before, the card is cut by the toolbar; after, it is complete and includes resources and preparation steps.](images/site/station.jpg)

*Figure 46. I16: before, the card is cut by the toolbar; after, it is complete and includes resources and preparation steps.*

- **Readable kitchen details.** The JSON remains available under *Advanced*.

![Figure 47. I16: kitchen details before and after.](images/site/layout-details.jpg)

*Figure 47. I16: kitchen details before and after.*

- **Empty states and error pages** with an explanation and the next possible action.

![Figure 48. I16: empty result and unknown page, before (left) and after (right).](images/site/empty-404.jpg)

*Figure 48. I16: empty result and unknown page, before (left) and after (right).*

**Limitations.** The dashboard does not display recent accounts because the API does not return the creation date. The state of a station is the availability recorded in the configuration, since the system has no telemetry.

**Tests.** `operations-polish.test.js` (18 tests).

### 4.13 I17 – Pizza quiz

**Description.** An additional feature, outside the backlog, suggests a pizza from the answers to 7 questions drawn from a set of 14. It runs only in the browser, does not store answers and requires no change to the API ([design](../flows/pizza-quiz/README.md)).

**Impasse.** A simple sum of points favoured the pizzas with more characteristics and the characteristics that appear in more of the drawn questions.

**Solution.** The score of each pizza is compared with the result expected from random answers to the same questions: the difference from the mean divided by the standard deviation.

![Figure 49. I17: normalised score of a pizza.](images/code/quizscore.png)

*Figure 49. I17: normalised score of a pizza.*

![Figure 50. I17: question and result of the quiz.](images/site/quiz.jpg)

*Figure 50. I17: question and result of the quiz.*

**Tests.** `pizza-quiz.test.js` (10 tests). One of them simulates random answers and requires each pizza to win between 1 % and 15 % of the time. The result does not consider allergens; the page states this and the card displays them.

## 5. Tests and regression evidence

### 5.1 Evolution of the unit test suites

Both suites were executed for this report on the source code of each version, with the same Node.js installation.

| Version | Front end | Back end | Total |
|---|---|---|---|
| 21 Nov – reviewed version | 291 | 1041 | 1332 |
| 6 Dec – before the first pass | 389 | 1142 | 1531 |
| 13 Dec – before the second pass | 417 (1 failed) | 1228 | 1645 |
| 22 Dec – final version | **526** | **1608** | **2134** |

```mermaid
xychart-beta
    title "Unit tests in each version (bars: back end, line: front end)"
    x-axis ["21 Nov", "6 Dec", "13 Dec", "22 Dec"]
    y-axis "Tests" 0 --> 1800
    bar [1041, 1142, 1228, 1608]
    line [291, 389, 417, 526]
```

The single failure of 13 December is the missing translation described in I03. It was introduced by the first improvement pass and detected by an existing test. The growth also includes the tests of features delivered in the same period by other user stories.

### 5.2 Tests by type of change

| Type | Files | Reason |
|---|---|---|
| **New** | Front end: `stock-rules`, `name-rules`, `json-locations`, `kitchen-floor-plan` (3 files), `visualization3d-viewer`, `visualization3d-layout-summary`, `customer-flow`, `navigation-ux`, `product-photos`, `menu-content`, `size-prices`, `spicy`, `drink-illustration`, `site-footer`, `menu-card-model`, `keyboard-a11y`, `a11y-store`, `operations-polish`, `pizza-quiz`. Back end: `auth.session-policy`, `seed-menu` | New rules |
| **Extended** | `stock.domain`, `stock.service`, `customers.domain`, `customers.service`, `kitchen-configuration.domain`, `order.domain`, `order-menu.domain`, `predefined-pizza.domain`, `predefined-pizza.service`, `external-auth.service`, `error-handler`, `navigation` | New cases of existing rules |
| **Changed with the rule** | Kitchen and assembly line fixtures (textures, walls, limits); `auth.session-policy` (optional phone); `theme-store` (browser colour); `seed-ai01-demo` (names and allergens) | The previous expectation was no longer correct |
| **Improved because they did not detect a defect** | `kitchen-configuration.service`, `kitchen-configuration.controller`; `.http` flows of kitchen, component types, products and orders | The mock did not reproduce the repository; the flows depended on random values |

### 5.3 Preservation of earlier functionality

| Evidence | Result | Scope |
|---|---|---|
| Front-end unit suite | 526 / 526 | Final version, 22 December |
| Back-end unit suite | 1608 / 1608 | Final version, 22 December |
| End-to-end API flows (`.http`) | 1330 / 1330 requests | Version of 18 December (`f9dec30`). **Not repeated** after the later back-end changes: `PATCH /customers/me` and prices per size |
| axe-core | 75 of 75 runs without violations | Final version, simulated API |

The link between this evidence and user story ENG04 must be completed by the team (Section 7).

## 6. Limitations and future work

**Not verified**

- No test was performed with a real screen reader (NVDA or VoiceOver). The conclusions about screen readers come from axe-core and from inspection of the accessibility tree.
- The browser checks used a simulated API. The complete interface was not tested against the real back end for this report.
- Zoom of 400 % was simulated by a width of 320 px.
- The new flow requests 6.6 to 6.9 and the full set of flows must be executed on the final version.

**Data to be confirmed by the restaurant**

- Address, telephone number, e-mail and opening hours are placeholders (`restaurant-info.js`).
- The allergens come from the menu file supplied to the team, with one addition (milk in the garlic bread). They must be confirmed before real use.
- The *house favourites* are an editorial choice and do not result from sales data.

**Technical debt**

| Item | Consequence | Possible solution |
|---|---|---|
| Photographs, chilli mark and quiz profiles depend on the product name or description | A renamed product loses them | Attributes in the product |
| Translations in the front end | A new product appears in one language | Fields for each language in the back end |
| Favourites stored in the browser | They do not follow the customer to another device | Storage in the customer record |
| Categories without an inactive state | Removal cannot be undone in the interface | State in the domain |
| Queue feed limited to 500 pizzas | The order flow can fail after many executions on the same database | Pagination or periodic cleaning |
| ADR-0055 (D1) describes a single font | Documentation differs from the code | Amendment of the ADR |

## 7. Links to be completed by the team

| Item | What is missing |
|---|---|
| Review minutes or notes | Source document of the feedback given orally in Sprints 1 and 2, especially for the course units without recorded feedback (Section 1.4) |
| R01 to R15 | Issue number of each user story (AA02, AA06, AA07, WEB02, WEB04, WEB06, VIS04) |
| R02 | Evidence of the 24-hour review rule, if the team wishes to claim it |
| I17 – pizza quiz | Issue number, if one is created |
| ENG04 | Link to the regression evidence of that user story |
| Final tag | Name of the tag of the final delivery |

## 8. Demonstration in the final presentation

The following sequence covers representative corrections. The *before* images of this report can be used as slides.

| Step | Demonstration | Items |
|---|---|---|
| 1 | *Stock → More → Stock count*: enter 5000 and observe the confirmation; then enter 200000 and observe the refusal | R07, R08 |
| 2 | *Kitchen configuration → Create new*: remove a comma and observe the highlighted line | R12 |
| 3 | In the same form, drag an oven onto the floor plan and observe the JSON | R10, R13 |
| 4 | *Create one* on the login page: enter an e-mail and open the activation link | R01 |
| 5 | Public area: hide products with milk, build a pizza and observe price and allergens | I09, I13 |
| 6 | Order a predefined pizza and compare the price with the price list | I12 |
| 7 | *My data*: change the telephone number | I10 |
| 8 | *3D visualisation*: select an oven; then repeat the camera movement with the keyboard | I14, I16 |
| 9 | Accessibility menu: text at 130 % and high contrast | I15 |
| 10 | Footer: notice about AI-generated images | R16 |

## 9. Conclusion

Every item of feedback recorded in the repository has an identified correction, with the exception of process rule R02, whose compliance cannot be demonstrated from the repository. Corrections that involved a business rule were made in the domain or application layer of the back end and repeated in the interface, so that both apply the same limits.

The improvements beyond the feedback added a public area, a guided ordering flow and accessibility options to what was mainly a management interface. During this work the team also found defects that the recorded reviews had not reported: destructive buttons without a visible label, valid kitchens refused by the API and an audit field that was never filled in.

The two unit test suites finish without failures on the final version. The main remaining risks are the end-to-end flows, which must be repeated on the final version, and the data that depend on confirmation by the restaurant.

## Appendix A – Commits

| Date | Commit | Description | Files | Lines |
|---|---|---|---|---|
| 21 Nov 2026 | [`ab8f0fc`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/ab8f0fc) | Back-end corrections after the Sprint 2 client review (R06 to R11, R14) | 54 | +2165 / −845 |
| 21 Nov 2026 | [`fdd91f4`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/fdd91f4) | Front-end corrections after the Sprint 2 client review (R03 to R08, R12) | 53 | +1756 / −315 |
| 21 Nov 2026 | [`999c9bf`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/999c9bf) | HTTPS, access logs without personal data and deployment script | 3 | +50 / −8 |
| 21 Nov 2026 | [`969833c`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/969833c) | AI04 report corrected | 1 | +5 / −5 |
| 01 Dec 2026 | [`c92c103`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/c92c103) | Self-registration and optional phone (R01, R15) | 60 | +1069 / −643 |
| 04 Dec 2026 | [`6c65ad8`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/6c65ad8) | Kitchen floor plan, walls and viewer tools (R13) | 79 | +8262 / −1115 |
| 07 Dec 2026 | [`695a55a`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/695a55a) | Global layout, header and zoom (I01) | 6 | +21 / −70 |
| 09 Dec 2026 | [`325eaae`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/325eaae) | Search bars, forms and filters (I02) | 12 | +86 / −40 |
| 09 Dec 2026 | [`4415321`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/4415321) | Tables, actions and data display (I03) | 7 | +162 / −33 |
| 10 Dec 2026 | [`9f6cd00`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/9f6cd00) | Profile, home page and shared resources (I04) | 8 | +191 / −34 |
| 10 Dec 2026 | [`abccbd2`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/abccbd2) | Kitchen page and 3D viewer (I05) | 8 | +226 / −10 |
| 18 Dec 2026 | [`f9dec30`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/f9dec30) | Language, demonstration data and service defects (I06) | 35 | +1256 / −450 |
| 18 Dec 2026 | [`b0f7ba4`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/b0f7ba4) | Surfaces and contrast (I07) | 3 | +58 / −31 |
| 20 Dec 2026 | [`eb09a2f`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/eb09a2f) | Header controls (I07) | 1 | +31 / −13 |
| 22 Dec 2026 | [`242bf2f`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/242bf2f) | Public area and ordering flow (I09) | 25 | +2784 / −228 |
| 22 Dec 2026 | [`5e1bf5c`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/5e1bf5c) | Navigation, workflow and self-service (I08, I10) | 97 | +3422 / −225 |
| 22 Dec 2026 | [`a4dbc2d`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/a4dbc2d) | Brand, menu, prices per size and translation (I11, I12) | 111 | +4912 / −219 |
| 22 Dec 2026 | [`b328492`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/b328492) | Landing page and notice about AI-generated images (I13, R16) | 10 | +464 / −151 |
| 22 Dec 2026 | [`c77eec2`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/c77eec2) | Menu cards (I13) | 11 | +477 / −116 |
| 22 Dec 2026 | [`205fe53`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/205fe53) | Keyboard, zoom and screen readers (I14) | 19 | +410 / −9 |
| 22 Dec 2026 | [`101b4d0`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/101b4d0) | Accessibility options (I15) | 26 | +809 / −18 |
| 22 Dec 2026 | [`3e3461c`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/3e3461c) | Dashboard, station inspection and error pages (I16) | 27 | +1440 / −48 |
| 22 Dec 2026 | [`476b805`](https://github.com/Departamento-de-Engenharia-Informatica/LEI-SEM5-PI-2026-27-3DI-01/commit/476b805) | Pizza quiz (I17) | 12 | +1358 / −4 |

## Appendix B – Reproduction of the evidence

```bash
# Unit tests of the final version
cd backend && npm test
cd frontend && npm test

# Source code of an earlier version in a separate folder
git worktree add ../laprizza-reviewed bdf46d9

# Code of a correction
git show ab8f0fc -- backend/src/domain/stock/stock.domain.js
```
