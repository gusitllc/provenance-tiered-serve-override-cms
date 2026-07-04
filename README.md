# Provenance-Tiered Database Serve-Override CMS over Immutable Container Assets

**A defensive publication + clean-room reference implementation.**

Author: **Gustavo Assuncao, PhD** · Publisher: **Gus IT LLC (Florida, USA)** · Date: **2026-07-03** · Version 1.0

---

## What this repository is

This repository establishes **dated public prior art** over a specific web content-management mechanism, and provides a small, dependency-free, offline-runnable reference implementation that demonstrates it. Its purpose is defensive: to place the mechanism in the public domain so that it remains free for everyone to use and **cannot later be monopolized by a patent**.

It is **not** a product, and it contains **no proprietary code and no credentials**. The reference code is clean-room and uses only the language runtime's standard library, with all external dependencies (the language model, the database) injected as stubs.

## The mechanism in one paragraph

A database "serve-override" is layered over an immutable set of static files baked into a container image. A **GET-only** resolver keyed on `(slug, locale, audience)` returns a published database row when one exists and otherwise **falls through** to the baked file — the image is a read-only floor and the running pod is never written. A fixed **reserved-slug set** (login, logout, auth, oauth, callback, session, signup) is **never overridable**, so security-critical routes always run baked code. Each row carries a **provenance** value (`admin_ui`, `external_api`, `ai_agent`, `migration`) that selects the **response security tier at serve time**: untrusted provenances are **sanitized at write** into a separate served column and served under a **strict Content-Security-Policy**, while **byte-trusted migration** rows serve like the baked originals (verbatim, no added CSP). **AI authorship** is a first-class provenance tier, structurally forced — via a mandatory tool call — into sanitize-on-write **drafts** that never auto-publish. Writes are **transactional** with an **append-only version audit** for instant rollback. With the feature flag **off**, behavior is pure baked-file serving.

The single novel nub: **row provenance drives the serve-time response security tier**, fused to an immutable-asset fall-through override, with **AI authorship as a forced-sanitize provenance tier**.

## Why it exists (the failure class it answers)

The mechanism was engineered against a real, dated operational failure class: mounting source/content files into a running container as filesystem overlays, which *silently shadows* the bytes baked into the image so a rebuild appears to deploy while stale content keeps serving. The fix is to keep all runtime content in a database consulted as a read-only fall-through *in front of* the baked assets — never as a filesystem mount *over* them. The container filesystem is never written and never shadowed.

## Repository contents

| Path | What it is |
|---|---|
| `DEFENSIVE-PUBLICATION.md` | The full ~5000-word technical disclosure with claims and diagrams |
| `docs/FIGURES.md` | Mermaid figures with captions |
| `docs/PRIOR-ART.md` | Referenced technologies, delta table, honest novelty nub |
| `docs/OPEN-SOURCE-APP.md` | How the reference maps to a deployable app + AKS/K8s sketch |
| `src/` | Clean-room, dependency-free, offline-runnable Node.js (ESM) reference |
| `src/README.md` | Reference-code notice + file table |

## Running the reference

```bash
cd src
node example.js
```

No installation, no network, no credentials. `example.js` exercises the full mechanism offline: baked fall-through, the reserved-slug invariant, provenance-tiered serving (untrusted sanitized+CSP vs. migration verbatim), forced-tool AI authoring landing as a sanitized draft, transactional append-only versioning, rollback, audience isolation, and the flag-off kill switch. It prints each assertion's result.

## How to cite

> Gustavo Assuncao. *Provenance-Tiered Database Serve-Override CMS over Immutable Container Assets.* Gus IT LLC, 2026-07-03. Defensive publication (public prior art).

## License

Dual-licensed:

- **AGPL-3.0-or-later** — free to use, study, modify, and redistribute under the terms of the GNU Affero General Public License, version 3 or later. Because this is a network-served mechanism, AGPL's network-copyleft applies: if you run a modified version as a network service, you must offer its source to users.
- **Commercial license** — available from **Gus IT LLC** for organizations that cannot meet AGPL terms. Contact **gus@gusit.de**.

Publishing under a copyleft license does not diminish the prior-art effect: the disclosure itself, dated 2026-07-03, is public and enabling, and bars later patenting of the disclosed mechanism regardless of the code license.

## Disclaimer

This document is a technical disclosure, not legal advice. It is published in good faith to establish public prior art. Empirically-tuned constants are withheld as trade secrets and marked `[WITHHELD — trade secret]`; their omission does not impair the enabling disclosure of the mechanism.

© 2026 Gus IT LLC (Florida, USA).