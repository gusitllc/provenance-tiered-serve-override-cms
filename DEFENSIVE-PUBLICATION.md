# Provenance-Tiered Database Serve-Override CMS over Immutable Container Assets

### A GET-only content overlay in which each stored row's data provenance selects the serve-time sanitization and Content-Security-Policy tier, with AI authorship as a first-class provenance tier structurally forced through sanitize-on-write drafts

| Field | Value |
|---|---|
| Document type | Technical Defensive Publication (public prior art) |
| Title | Provenance-Tiered Database Serve-Override CMS over Immutable Container Assets |
| Author | Gustavo Assuncao, PhD |
| Publisher | Gus IT LLC (Florida, USA) |
| Publication date | 2026-07-03 |
| Version | 1.0 |
| Classification | Public |
| License | AGPL-3.0-or-later + commercial (contact gus@gusit.de) |
| Deposit channel | Public Git repository; third-party timestamped prior-art archives |
| Field | Applications / business software — website content management |

## Abstract

This document discloses, as enabling public prior art, a content-management mechanism that layers a database-backed content overlay on top of an immutable set of static assets baked into a container image. A single GET-only "serve-override" resolver, keyed on the tuple `(slug, locale, audience)`, returns a published database row when one exists and otherwise falls through to the baked file. The image is the read-only floor; the running pod is never written at request time. Two structural properties are central. First, a reserved-slug set — authentication, session, and OAuth callback paths — is never overridable, so security-critical routes always execute baked, reviewed code regardless of database state. Second, and the principal contribution, a per-row **provenance** enumeration (`admin_ui`, `external_api`, `ai_agent`, `migration`) selects the **response security tier at serve time**: untrusted provenances are sanitized at write into a separate served column and are served under a strict Content-Security-Policy (CSP), whereas byte-trusted migrated rows serve like the baked originals with no added CSP. Large-language-model (LLM) authorship is a first-class provenance tier, structurally forced — through a mandatory tool call — into the sanitize-on-write draft path, so machine-authored HTML can never bypass sanitization. Writes are transactional and paired with an append-only version audit enabling instant rollback. When the feature flag is off, behavior degrades to pure baked-file serving. The mechanism was engineered specifically against a documented failure class in which container-file overlays silently shadow rebuilt image bytes.

---

## 1. Executive Summary

### 1.1 Thesis

Modern web platforms increasingly want to edit a "static" marketing or documentation site without rebuilding and redeploying a container image — for speed, for non-engineer authors, and for machine (LLM) authoring. The naive way to do this is to make the running container mutable: write files into the pod, or mount an editable overlay over the image's asset directory. Both approaches are operationally hazardous. A live edit is lost on the next pod restart; worse, an overlay mount can silently *shadow* freshly built image bytes, so a genuine code fix appears deployed while stale content keeps serving. This is not hypothetical: it is a concrete, dated failure class the mechanism below was engineered against (see §2.3).

This publication discloses a mechanism that gets the editing agility without giving up immutability. The container image remains a strictly read-only floor. A database overlay is consulted **only** for GET requests and **only** as an *override* that can be absent; when it is absent, or disabled, the baked file serves unchanged. The novel core is that each override row carries a **provenance** label describing *who or what authored it*, and that label — not the request, not the user, not a per-page toggle — deterministically selects the security posture (sanitization policy applied at write, and Content-Security-Policy applied at serve). Untrusted authorship (a human admin, an external API client, or an AI agent) is contained; trusted, byte-verified migration content is served with the same fidelity as the original baked file. AI authorship is elevated to its own provenance tier and is *structurally* — not merely by convention — forced through sanitize-on-write.

### 1.2 Contributions

1. **A GET-only, fall-through serve-override over immutable container assets.** The database can only *add* or *replace* what a GET would have served; it can never cause a write to the container filesystem, and a missing/disabled override yields the exact baked-file behavior. (§3.1)
2. **A never-overridable reserved-slug invariant.** Authentication, session, OAuth, and signup paths are excluded from override before any database lookup, so the overlay can never redefine a security-critical route. (§3.2)
3. **Provenance-tiered response security.** A per-row provenance enum selects a *write-time sanitization policy* and a *serve-time CSP tier*. Untrusted provenances are sanitized into a distinct served column and served under strict CSP; byte-trusted migration provenance serves verbatim like the baked original. (§3.3–§3.4)
4. **AI authorship as a first-class, structurally-contained provenance tier.** LLM output is obtained exclusively through a forced tool call and is always persisted as a sanitize-on-write draft with provenance `ai_agent`; it can never reach the served column untreated and never auto-publishes. (§3.5)
5. **Transactional writes with an append-only version audit.** Every write persists the page row and an immutable version row atomically, enabling instant, non-destructive rollback and a tamper-evident authorship trail. (§3.6)
6. **A flag-gated, fail-safe default.** With the flag off the entire override path is inert and the system is a pure static-file server. (§3.7)

### 1.3 What is explicitly *not* claimed

Static-site generation, generic HTML sanitization, generic CSP, generic feature flags, generic CMS storage of pages in a database, and generic content-audit trails are each individually old and are **not** claimed. The disclosure's purpose is to place the *specific combination and structural arrangement* — provenance-driven serve-time security tiering fused to an immutable-asset fall-through override, with AI authorship as a forced-sanitize provenance tier — into the public domain so that it cannot be later monopolized by a patent.

---

## 2. Problem and the Inadequacy of Prior Art

### 2.1 The three tensions

Any system that lets a nominally-static site be edited at runtime faces three tensions simultaneously:

- **Immutability vs. editability.** Immutable container images give reproducible, auditable deployments and trivial rollback. Runtime editability appears to require mutating the running artifact.
- **Trust heterogeneity of content.** Content arrives from very different sources with very different trust: a byte-for-byte migration of an already-reviewed page is not the same risk as free-form HTML typed by an admin, posted by an external integration, or generated by an LLM. Treating them uniformly is either too permissive (sanitize nothing, ship XSS) or too restrictive (sanitize/strip everything, break the legitimate interactive pages).
- **Machine authorship.** Once an LLM can author pages, the system must guarantee that model output — which is by construction untrusted and potentially adversarially influenced via prompt injection — cannot bypass whatever protections apply to human-authored content.

### 2.2 Why existing approaches fall short

- **Traditional database CMS (WordPress-class).** Pages live in a database and are rendered at request time, but the *container/app is itself mutable* (plugins, themes, uploads write to disk), there is no immutable baked floor to fall back to, and security posture is global (a site-wide sanitizer configuration), not per-row and not provenance-derived. Trusted and untrusted content share one policy.
- **Static-site generators (SSG) + headless CMS.** These rebuild artifacts from a content store on every change. They are immutable but *not runtime-overridable*: a content change requires a build+deploy, which defeats the speed goal and re-introduces the very build/deploy cost the overlay avoids. They also apply one render/sanitize pipeline uniformly.
- **Edge/CDN HTML rewriting and A/B overlays.** These can substitute response bodies by path, but they key on request attributes (cookie, geo, path), not on the *provenance of the substituted content*, and they carry no notion that "content authored by X must be served under security tier Y."
- **Generic per-response CSP frameworks.** CSP is routinely set per-route or globally. What is absent from prior art is CSP tier selection driven by the *stored data's provenance label* rather than by the route or a static config.
- **LLM content pipelines.** Where LLMs generate site content, sanitization is typically a downstream, *optional* step in application code — a convention a future refactor can drop. None structurally *force* model output through sanitize-on-write by construction, and none model AI authorship as a distinct provenance tier that a serve-time security decision keys on.

### 2.3 The overlay-drift failure class (design driver)

The mechanism was engineered against a concrete, dated operational failure class observed in a production gateway: source files were mounted into the running container as filesystem `subPath` overlays. Because such an overlay *shadows* the file baked into the image, a rebuild of the image silently had no effect for the overlaid paths — a guarded-path fix appeared to deploy while the old, overlaid code kept running. The lesson generalized into a hard design constraint: **runtime content must never be delivered by shadowing image bytes on the container filesystem.** The disclosed serve-override satisfies this by keeping all runtime content in the database and consulting it as a read-only *fall-through in front of* the baked assets, never as a filesystem mount over them. The container filesystem is never written and never shadowed; the image is always the authoritative floor.

---

## 3. The Mechanism in Detail

### 3.1 GET-only serve-override with baked fall-through

The site is served by an HTTP router that mounts, **in order**: (1) the REST authoring API; (2) the DB serve-override handler; (3) the baked static-file handlers reading a read-only public directory. The ordering is load-bearing: the override runs *before* the static handlers so it can pre-empt them, but it is a pure *decision to serve-or-defer* — on any negative decision it calls `next()` and the baked handler serves the original file.

The override handler applies a strict sequence of gates, and *any* gate failing yields fall-through:

```mermaid
flowchart TD
  A[HTTP request] --> B{method == GET?}
  B -- no --> Z[next → baked/static or API]
  B -- yes --> C[parse path → slug, locale, audience]
  C --> D{first slug segment ∈ RESERVED?}
  D -- yes --> Z
  D -- no --> E{feature flag ON?}
  E -- no --> Z
  E -- yes --> F{internal audience && no auth?}
  F -- yes --> Z
  F -- no --> G[getPublishedPage slug, locale, audience]
  G --> H{published row found?}
  H -- no --> Z
  H -- yes --> I[select provenance tier]
  I --> J[serve served-column body\n+ no-cache\n+ conditional CSP]
  Z --> K[baked file from read-only image dir]
```

Only `GET` is overridable. Non-GET methods are never intercepted by the override; state-changing operations go exclusively through the authenticated REST API (§3.6). This is what makes the override incapable of causing a filesystem write: it has no write verb and no filesystem write path. The handler literally never opens the public directory for writing; the baked directory is mounted read-only.

Path parsing derives the resolution key. The raw path is normalized (empty path → the index document). A leading two-letter segment is interpreted as a locale prefix and stripped, so `/{locale}/{slug}` and `/{slug}` both resolve to the same slug under different locales. The remaining path is the `slug` (a page *path*, e.g. `index.html` or `docs/crm.html`, deliberately not an opaque id). Audience defaults to `external`; a distinguished `internal/…` prefix marks internal pages, which additionally require an authenticated principal or the override defers.

### 3.2 The never-overridable reserved-slug invariant

Before any database work, the first slug segment is checked against a fixed reserved set — the authentication and session family: `login`, `logout`, `auth`, `oauth`, `callback`, `session`, `signup`. If the segment is reserved, the handler immediately defers to baked code. This is a structural guarantee that the content overlay **cannot** redefine a security-critical route. No published row, of any provenance, at any locale or audience, can shadow the login page or an OAuth callback. The check precedes the flag check and the database lookup, so it holds even under misconfiguration or a compromised content store. The reserved set is a small, explicit, code-reviewed allow-*exclusion* list; production deployments may extend it, but the specific reserved membership tuning is [WITHHELD — trade secret] where it encodes deployment-specific auth topology.

### 3.3 Per-row provenance and the two policy axes

Every override row carries a `source` (provenance) value drawn from a closed enumeration:

| Provenance | Meaning | Trust | Write-time policy | Serve-time CSP |
|---|---|---|---|---|
| `migration` | Byte-for-byte import of an already-reviewed baked page | byte-trusted | byte-copy into served column (no stripping) | none added — serves like the baked original |
| `admin_ui` | Free-form HTML authored by a human admin | untrusted | sanitize-on-write | strict CSP |
| `external_api` | HTML posted by an external integration/IDE via REST | untrusted | sanitize-on-write | strict CSP |
| `ai_agent` | HTML produced by an LLM author | untrusted | sanitize-on-write | strict CSP |

Provenance thus drives **two independent policy axes**:

- a **write-time content axis** — whether the raw authored bytes are passed through a sanitizer before being stored in the served column, or copied verbatim; and
- a **serve-time transport axis** — whether a strict Content-Security-Policy header is attached to the response.

The two axes are consistent by construction (untrusted → sanitize + CSP; byte-trusted → verbatim + no added CSP) but are conceptually separate, giving defense-in-depth: even if the write-time sanitizer had a gap, the serve-time CSP on untrusted rows would still block inline/remote script execution; and even without CSP, migrated content was byte-verified at import.

```mermaid
flowchart LR
  subgraph WRITE[Write path — provenance selects content policy]
    W1[raw authored HTML] --> W2{provenance untrusted?}
    W2 -- yes --> W3[sanitize-on-write] --> W4[served column]
    W2 -- no / migration --> W5[byte-copy verbatim] --> W4
    W4 --> W6[checksum + append version]
  end
  subgraph SERVE[Serve path — provenance selects transport tier]
    S1[published row] --> S2{provenance untrusted?}
    S2 -- yes --> S3[strict CSP + no-cache]
    S2 -- no / migration --> S4[no added CSP + no-cache]
    S3 --> S5[send served column]
    S4 --> S5
  end
  W6 -. later .-> S1
```

Crucially, the sanitization is applied **once, at write**, and the result is persisted in a *separate served column* distinct from the originally-submitted content column. The serve path never sanitizes on the hot path — it emits the already-safe served column verbatim. This makes serving cheap and deterministic and means the served bytes are auditable and checksummed exactly as they will be delivered.

### 3.4 Why byte-trusted migration content is served verbatim

A deliberate and non-obvious property: migrated rows are served **without** an added CSP and from a verbatim (non-stripped) served column, so they behave *identically* to the baked originals they replace — including any legitimate inline `<script>` and any embedded live widget the original page depended on. This is safe precisely because migration provenance means the bytes are a faithful copy of already-reviewed, baked assets (they can be, and are, checksum-verified against the source at import). Applying strict CSP or aggressive stripping to them would break the very pages they are meant to reproduce. This is the payoff of making the security tier a function of *provenance* rather than of route or a global switch: the system can host both a locked-down, sanitized admin/AI page and a fully-interactive migrated page from the *same* table and the *same* serve path, each under the correct posture, chosen by a single enum value.

### 3.5 AI authorship as a forced-sanitize provenance tier

The most security-relevant contribution is the structural containment of machine authorship. LLM authoring is not "call a model, then remember to sanitize." It is arranged so that the model *cannot* return content except through a single mandatory tool, and the server *cannot* store that content except as a sanitize-on-write draft:

```mermaid
sequenceDiagram
  participant U as Authenticated requester
  participant S as Serve/API layer
  participant L as LLM (via injected completion fn)
  participant D as Transactional store
  U->>S: POST author {brief, slug, locale, audience}
  S->>L: completion(messages, tools=[emit_page], tool_choice=FORCE emit_page)
  L-->>S: tool_call emit_page{title, html}
  Note over S: no free-text return path exists;\nmodel MUST use emit_page
  S->>S: sanitize(html) → served column
  S->>D: upsertPage(source=ai_agent, status=draft, checksum)
  D-->>S: draft row + appended version
  S-->>U: draft returned for human review/publish
```

Three structural facts make this a *tier*, not a convenience:

1. **Forced tool call.** The completion request pins `tool_choice` to the `emit_page` function. The model has no channel to return page content other than the tool's typed `{title, html}` arguments; a response lacking the `emit_page` call is rejected as an error. There is no free-text-to-page path to forget to sanitize.
2. **Mandatory sanitize-on-write.** The server sanitizes the tool's `html` before persistence, exactly as for the other untrusted provenances, and stamps `source = ai_agent`.
3. **Draft-only landing.** AI output persists with `status = draft`; it is never auto-published. Publication is a separate, capability-gated human action (§3.6). Prompt-injection that coaxes the model into emitting a malicious script therefore (a) is stripped at write, (b) would be served under strict CSP even if a strip were missed, and (c) cannot go live without a human publishing it.

Because the serve-time security tier keys on `source`, and AI content is stamped `ai_agent` (untrusted), the model's output is *automatically* placed in the strict tier by the same mechanism that governs human-untrusted content — no separate code path, no special-casing that could drift out of sync.

### 3.6 Transactional writes and append-only version audit

Every write — create, update, publish, rollback — executes inside a single database transaction that atomically (a) upserts the page row and (b) appends an immutable row to a version-history table. The version number is a monotonically increasing per-page counter (`MAX(version)+1`). The history table is append-only: publish snapshots a version, and rollback does **not** rewrite history — it restores a prior version's content as a *new* published version, appending forward. This yields an instant, non-destructive rollback and a tamper-evident authorship trail (each version records slug, locale, audience, status, content, served bytes, provenance, and the acting principal). The upsert also keeps a legacy `published` boolean synchronized with a richer `status` field for backward compatibility with pre-existing domain routes.

```mermaid
sequenceDiagram
  participant A as API (capability-gated)
  participant T as DB transaction
  A->>T: BEGIN
  T->>T: upsert pages row (served column, checksum, status)
  T->>T: v = MAX(version)+1 for page
  T->>T: INSERT page_versions (append-only, v, principal)
  A->>T: COMMIT (both or neither)
```

All mutating REST endpoints sit behind authentication and a fine-grained capability check (`read`, `write`, `publish`). External-API writes are stamped `external_api`; admin-UI writes `admin_ui`; AI writes `ai_agent`; only an import job produces `migration`. Provenance is therefore assigned by the *server at the trust boundary*, not supplied by the client, so a client cannot self-declare byte-trusted status to escape sanitization.

### 3.7 Flag-gated fail-safe default

The entire override is gated by a single feature flag, default **off**. With the flag off, the override handler defers on every request and the system is a pure read-only static-file server backed by the immutable image — the safest possible state. The flag is resolved from configuration with an environment-variable fallback so a runtime enable is honored even where a baked configuration store would otherwise shadow it (a robustness lesson from the overlay-drift class). Turning the feature off is a complete, instant disablement that requires no redeploy and cannot leave partial state, because the database rows simply stop being consulted.

---

## 4. Data Model

Two tables (schema names illustrative):

**`pages`** — one row per `(slug, locale)`:

| Column | Notes |
|---|---|
| `id` | text primary key |
| `slug` | page path without locale prefix (e.g. `index.html`, `docs/crm.html`) |
| `locale` | language code; part of the unique key |
| `audience` | `external` \| `internal` |
| `title`, `content` | authored inputs (content = originally submitted bytes) |
| `served_html` | the served column — sanitized (untrusted) or byte-copied (migration) |
| `status` | `draft` \| `published` |
| `published` | legacy boolean kept in sync with `status` |
| `source` | provenance enum: `admin_ui` \| `external_api` \| `ai_agent` \| `migration` |
| `content_type` | defaults `text/html` |
| `checksum` | SHA-256 of the served bytes |
| `metadata` | JSON |
| `created_at`, `updated_at`, `sort_order` | housekeeping |

Uniqueness on `(slug, locale)`; a covering index on `(slug, locale, audience, status)` supports the single hot read.

**`page_versions`** — append-only audit, one row per write:

| Column | Notes |
|---|---|
| `id` | identity primary key |
| `page_id` | FK → `pages`, cascade on delete |
| `version` | per-page monotonic counter |
| `slug, locale, audience, status` | snapshot |
| `content, served_html, source` | snapshot of inputs, served bytes, provenance |
| `created_by`, `created_at` | acting principal + time |

Unique `(page_id, version)`.

```mermaid
erDiagram
  PAGES ||--o{ PAGE_VERSIONS : "append-only history"
  PAGES {
    text id PK
    text slug
    text locale
    text audience
    text served_html
    text status
    text source "provenance enum"
    text checksum
  }
  PAGE_VERSIONS {
    bigint id PK
    text page_id FK
    int version
    text served_html
    text source
    text created_by
  }
```

The single hot query is: `SELECT … WHERE slug=$1 AND locale=$2 AND audience=$3 AND status='published' LIMIT 1`. Audience isolation is enforced *in SQL*, not in application filtering, so an external request can never resolve an internal published row.

---

## 5. Worked Example

Consider a deployment whose image bakes `index.html` and `pricing.html`, with the flag **on**.

1. **No override present.** `GET /pricing.html` finds no published row → fall-through → the baked `pricing.html` serves unchanged, `no-cache`. The database was consulted read-only and declined.
2. **Admin edits the hero.** An admin posts new HTML for `index.html` via the authenticated API. Provenance `admin_ui`; the server sanitizes it (any `<script>` and inline handlers stripped) into `served_html`, stores `status=draft`, appends version 1. Nothing is live yet. The admin publishes → `status=published`, version 2 appended. Now `GET /` resolves the row and serves the sanitized bytes **under strict CSP**. A payload like `<img onerror=…>` never survives the write, and even a missed vector cannot execute under the CSP.
3. **Migration of an interactive page.** An import job copies the already-reviewed `docs/crm.html` — which contains a legitimate inline chat widget `<script>` — byte-for-byte, checksum-verified, provenance `migration`. `GET /docs/crm.html` now serves those exact bytes **without added CSP**, so the widget keeps working, identical to the baked original.
4. **AI authors a landing page.** A requester posts a brief for `campaign/spring.html`. The model is called with `emit_page` forced; it returns `{title, html}`. Even if the brief was adversarial and the model emitted `<script>steal()</script>`, the server sanitizes it out at write, stamps `ai_agent`, stores it as a **draft** under strict CSP tier, and returns it for review. It cannot go live until a human with the publish capability publishes it.
5. **Rollback.** The published `index.html` regresses. An operator rolls back to version 2; the store appends a *new* published version restoring version 2's served bytes. History is never rewritten; the regression remains in the audit trail.
6. **Reserved route.** A malicious or buggy write attempts `slug = login`. The write can store a row, but the serve override checks `login ∈ RESERVED` *before* any lookup and always defers to baked auth code. The overlay can never own the login page.
7. **Kill switch.** Turning the flag off makes every request fall through to baked files instantly, no redeploy, no partial state.

---

## 6. Prior-Art Delta

| Dimension | Traditional DB CMS | SSG + headless CMS | Edge/CDN rewrite | **This mechanism** |
|---|---|---|---|---|
| Runtime artifact | mutable | immutable, rebuild-to-change | immutable origin | **immutable; DB is a read-only fall-through overlay** |
| Runtime edit without rebuild | yes | no | limited | **yes, GET-only override** |
| Filesystem write at runtime | yes (uploads/plugins) | no | no | **never — no write verb, read-only mount** |
| Security posture granularity | global config | global pipeline | per-request rule | **per-row, provenance-derived** |
| Driver of serve-time CSP tier | route/global | n/a | request attributes | **stored data provenance** |
| Trusted vs. untrusted content in one path | no | no | no | **yes — migration verbatim vs. untrusted sanitized+CSP** |
| AI authorship containment | ad-hoc/optional | ad-hoc | n/a | **forced tool + sanitize-on-write draft tier** |
| Reserved security routes | not modeled | n/a | n/a | **never-overridable invariant** |
| Rollback | plugin/backup | git + redeploy | config revert | **append-only versions, instant** |

**The novelty nub:** *row provenance selecting the response security tier at serve time*, fused to an immutable-asset fall-through override, with *AI authorship as a first-class provenance tier structurally forced through sanitize-on-write drafts*. Each ingredient is individually known; the specific structural fusion — and in particular letting a single per-row enum simultaneously pick the write-time sanitization policy and the serve-time transport (CSP) tier, while making trusted migrated content serve with baked-original fidelity — is the contribution placed here into the public domain.

---

## 7. Claims (defensive — descriptive, not granting)

These numbered statements delimit the disclosed subject matter so that it reads on any later attempt to claim it.

**Independent claim.**

**1.** A method for serving web content, comprising: baking a set of static assets into an immutable container image served read-only; for a GET request, deriving a resolution key comprising a slug, a locale, and an audience; consulting a database for a published row matching the key and, if none is found or a feature flag is disabled, serving the corresponding baked asset unchanged; wherein each database row stores a provenance value from a closed enumeration; and wherein the provenance value selects a serve-time response security tier such that rows of an untrusted provenance are served from a write-time-sanitized served column under a strict Content-Security-Policy while rows of a byte-trusted migration provenance are served from a verbatim served column without an added Content-Security-Policy; and wherein no database row is permitted to cause a write to the container filesystem.

**Dependent claims.**

**2.** The method of claim 1, wherein a fixed reserved set of slugs comprising authentication and session paths is excluded from override before consulting the database, such that no row of any provenance can shadow those paths.

**3.** The method of claim 1, wherein the provenance enumeration consists of an admin-user tier, an external-API tier, an AI-agent tier, and a migration tier.

**4.** The method of claim 3, wherein the AI-agent tier obtains content exclusively via a language-model completion in which a tool call is forced, such that the model cannot return page content other than through a typed tool argument.

**5.** The method of claim 4, wherein AI-agent content is persisted only as a draft and never auto-published, publication requiring a separate capability-gated action.

**6.** The method of claim 1, wherein sanitization is applied once at write time and the result is stored in a served column distinct from an originally-submitted content column, and the serve path emits the served column verbatim without hot-path sanitization.

**7.** The method of claim 1, wherein each write executes in a single transaction that atomically upserts the page row and appends an immutable row to a per-page monotonically-versioned history table.

**8.** The method of claim 7, wherein rollback restores a prior version as a new appended published version without rewriting history.

**9.** The method of claim 1, wherein the serve override is mounted before baked static handlers and defers by falling through to those handlers on any negative gate.

**10.** The method of claim 1, wherein provenance is assigned by the server at the trust boundary and cannot be supplied by a client, so a client cannot self-declare byte-trusted status.

**11.** The method of claim 1, wherein audience isolation is enforced within the database query such that an external request cannot resolve an internal published row.

**12.** The method of claim 1, wherein a served-byte checksum is stored per row and per version.

**13.** The method of claim 1, wherein the feature flag is resolved from configuration with an environment-variable fallback so a runtime enable is honored even where a baked configuration store would otherwise shadow it.

**14.** The method of claim 1, wherein a leading two-letter path segment is interpreted as a locale prefix and stripped to form the slug, so localized and non-localized paths resolve to a common slug.

**15.** The method of claim 1, wherein migration-provenance rows are checksum-verified against the baked source at import to justify verbatim serving.

**16.** The method of claim 1, wherein all responses served from the override carry a no-cache directive.

**17.** A system comprising a processor and memory configured to perform the method of any of claims 1–16.

---

## Appendix A — Reference Implementation Notes

A clean-room, dependency-free, offline-runnable reference implementation accompanies this disclosure (`src/`). It demonstrates: path→key parsing, the reserved-slug and flag gates, the provenance-tier table driving write-time sanitization and serve-time CSP, the forced-tool AI author with an injectable model stub, and the transactional append-only store. It uses only the language runtime's standard library, injects all external dependencies (model, store) as stubs, and contains no credentials.

## Appendix B — Withheld Constants

Empirically-tuned parameters are withheld as trade secrets and marked `[WITHHELD — trade secret]` throughout: the production reserved-slug membership where it encodes deployment-specific auth topology; sanitizer allow-list tuning; audience-cohort weighting; and rollout-cohort sizing. Their omission does not impair enabling disclosure of the mechanism, which is fully specified above.

## Appendix C — License and Provenance of this Document

© 2026 Gus IT LLC (Florida, USA). Licensed AGPL-3.0-or-later; commercial licensing available via gus@gusit.de. This document and the accompanying repository are published to establish dated public prior art. Publication date: 2026-07-03.