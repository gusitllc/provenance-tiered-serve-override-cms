# Reference Implementation — clean-room, illustrative

**Clean-room notice.** The code in this directory is an original, clean-room illustration written solely to demonstrate the mechanism described in `../DEFENSIVE-PUBLICATION.md`. It contains **no proprietary source, no secrets, and no credentials**. It depends only on the Node.js standard library (`node:crypto`) and runs **offline** with no network access and no external services. All external dependencies — the language model and the database — are provided as **injectable stubs**. The sanitizer here is a deliberately simplified, illustrative scrubber; a production system uses a vetted allow-list HTML sanitizer and treats the strict serve-time CSP as the primary barrier.

**Requirements.** Node.js 18+ (ESM). No `npm install`.

**Run.**

```bash
node example.js
```

`example.js` builds an in-memory transactional store and an offline "model" stub, then asserts the full behavior of the mechanism and prints a pass/fail line for each property.

## Files

| File | Responsibility |
|---|---|
| `core.js` | Path→key parsing; reserved-slug and flag gates; the provenance→tier policy table; write-time `servedHtmlFor` (sanitize vs. byte-copy); the GET-only serve resolver returning a response descriptor or `null` (fall-through). No proprietary code. |
| `sanitize.js` | Illustrative DOM-free sanitizer (strips scripts, inline event handlers, and script/data URIs) and a SHA-256 checksum helper. Not production-grade — the CSP is the real barrier. |
| `ai-author.js` | AI authoring via a **forced** `emit_page` tool call over an **injected** completion function; returns `{title, html}` or throws if the model failed to emit through the tool. No real provider, no credentials. |
| `store.js` | In-memory store with a snapshot-based transaction primitive and an **append-only** version log; implements `getPublishedPage`, `upsertPage`, `publishPage`, `getVersions`, `rollback`. Stands in for a parameterized SQL facade. |
| `example.js` | Offline end-to-end harness exercising every property in the disclosure. |
| `schema.sql` | Illustrative DDL for the `pages` and append-only `page_versions` tables (provenance enum, served column, checksum, uniqueness, covering index). |

**Provenance is assigned server-side.** In every write path the provenance (`source`) is set by the server at the trust boundary; a client cannot self-declare `migration` (byte-trusted) status to escape sanitization. This is faithful to the disclosed mechanism.

**License.** AGPL-3.0-or-later + commercial (contact gus@gusit.de). © 2026 Gus IT LLC.