## From Reference Mechanism to an Open-Source Application

This note sketches how the disclosed mechanism maps onto a deployable open-source application, and a container/Kubernetes deployment outline. It is illustrative; nothing here is required to practice or understand the mechanism, which is fully specified in the disclosure.

### Application shape

The reference maps cleanly onto a small web service with three parts:

1. **Serve layer (public, read-only).** An HTTP router that mounts, in order: the authoring REST API, the DB serve-override handler, and the baked static-file handlers over a read-only asset directory. The override implements Figure 1's gate chain and the provenance→tier selection of Figure 2. This is the only surface exposed to anonymous traffic, and it is GET-only for overridden content.

2. **Authoring API (authenticated).** CRUD for pages plus `publish`, `versions`, `rollback`, and an `agent` (AI author) endpoint. Every route is behind authentication and a fine-grained capability (`read` / `write` / `publish`). The server assigns provenance at this trust boundary — `admin_ui` for the admin UI, `external_api` for external integrations, `ai_agent` for the AI author — so clients cannot self-declare `migration` (byte-trusted) status.

3. **Migration/import job.** A one-shot job that imports already-reviewed baked pages byte-for-byte, checksum-verifying each against its source, and stamps provenance `migration`. This is the only producer of byte-trusted rows.

An admin single-page UI (vanilla JS, no build step) provides list/edit/publish/rollback and an "author with AI" action. The store is any SQL database exposing a transaction primitive; the two tables are `pages` and the append-only `page_versions`.

### Mapping reference files → app modules

| Reference file | App module |
|---|---|
| `core.js` (parse, gates, tier table, serve) | serve-override router + provenance policy |
| `sanitize.js` | sanitize-on-write library |
| `ai-author.js` (forced `emit_page`, injected model) | AI authoring adapter over the platform's LLM bridge |
| `example.js` | integration test / smoke harness |
| `schema.sql` | migration adding the pages/versions columns and indexes |

In a real platform the injected model stub is replaced by the platform's single LLM bridge (all model calls routed through one function; model id resolved from policy, never hardcoded), and the injected store stub by the platform's parameterized DB facade. Neither substitution changes the mechanism.

### Container and Kubernetes deployment outline

- **Immutable image.** The static assets are baked into the image at build time and mounted **read-only** at runtime. The image is the authoritative floor. Critically, no configuration should mount editable overlays over the asset path — the overlay-drift failure class (see disclosure §2.3) arises precisely when a filesystem `subPath` mount shadows baked bytes so a rebuild silently has no effect. All runtime content lives in the database instead.
- **Config/flag.** The `SITE_STUDIO_ENABLED`-style flag is delivered via config map / environment, default off. Resolution prefers config but falls back to the environment variable, so a runtime enable is honored even if a baked config store holds a stale value.
- **Database.** A managed Postgres (e.g. a CloudNativePG cluster) holds the two tables. Connection pooling in transaction mode is fine because each write is a short, self-contained transaction.
- **Deployment on AKS (sketch).** A `Deployment` runs the service pods (read-only root filesystem, read-only asset volume). A one-shot `Job` runs the migration/import. A `Service` + ingress exposes only the serve layer publicly; the authoring API is additionally protected by authentication and capability checks at the application layer. Rolling updates simply replace pods with a newer immutable image; because content is in the database, a rollback of the *image* never loses content, and a content rollback is an append-only version restore independent of the image.
- **Kill switch.** Flipping the flag off returns the fleet to pure baked-file serving instantly, with no redeploy and no partial state — a clean operational safety valve.

### Licensing

The reference implementation and this application sketch are published under AGPL-3.0-or-later with a commercial option (contact gus@gusit.de). The AGPL choice is deliberate for a network-served CMS: it keeps derivative network services open. Commercial licensing is available for organizations that cannot meet AGPL's network-copyleft terms.