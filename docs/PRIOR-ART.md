## Prior Art and Novelty Analysis

This section situates the disclosed mechanism against real, publicly-documented technologies and isolates the honest point of novelty. The assessed prior-art strength is **medium-high**: the constituent ingredients are individually well known; the specific structural fusion is not.

### Referenced technologies (representative, publicly documented)

- **Database-backed CMS (WordPress, Drupal, Ghost).** Store pages/posts in a database and render at request time; support revisions and roles. They run on a *mutable* application (themes, plugins, media uploads write to disk) and apply a *global* sanitization/rendering configuration. Security posture is not per-row and is not derived from content provenance.
- **Static-site generators + headless CMS (Hugo, Eleventy, Next.js static export, Contentful, Sanity, Strapi).** Content lives in a store; a build compiles immutable artifacts. Immutable but *not runtime-overridable*: content changes require a build+deploy. One render/sanitize pipeline is applied uniformly.
- **Content Security Policy (W3C CSP Level 3).** A standard response-header mechanism to constrain script/style/resource origins. Routinely configured per-route or globally; the standard does not contemplate selecting the policy from the *provenance of stored content*.
- **HTML sanitization libraries (DOMPurify, sanitize-html, OWASP Java HTML Sanitizer).** Allow-list sanitizers applied at input or output. Sanitize-on-write into a separate served column is a known pattern; keying whether to sanitize on a per-row provenance enum is not their concern.
- **Edge/CDN HTML rewriting and A/B overlays (Cloudflare Workers/HTMLRewriter, Akamai EdgeWorkers, Vercel middleware, feature-flag platforms such as LaunchDarkly/Split).** Substitute or mutate responses keyed on *request* attributes (path, cookie, geo, bucket). They do not attach a security tier to the *authorship provenance* of the substituted body.
- **Immutable infrastructure and read-only container roots (12-factor, read-only rootfs, distroless).** Advocate immutable, read-only runtime artifacts. They do not provide a runtime content-override layer.
- **LLM content-generation pipelines and tool/function calling with forced tool choice (OpenAI/Anthropic tool-use APIs).** Forced tool choice is a known API feature. Using it to *guarantee* that model-authored web content can only enter a sanitize-on-write draft path — as a provenance tier that a serve-time security decision keys on — is not a documented pattern.
- **Provenance/lineage systems (W3C PROV, supply-chain provenance).** Record where data came from for audit/trust decisions. They do not, to the author's knowledge, use a content row's provenance to select the *HTTP response security tier at serve time* for a web CMS.

### Delta table

| Ingredient | Known in prior art | Disclosed combination adds |
|---|---|---|
| DB pages rendered at request time | yes (WP/Drupal) | immutable read-only baked floor with GET-only fall-through override; never writes filesystem |
| Immutable artifacts | yes (SSG, read-only rootfs) | runtime editability *without* rebuild, via DB override in front of image |
| Per-route / global CSP | yes (CSP L3) | CSP tier selected by **stored row provenance**, not route |
| Sanitize-on-write to served column | yes (DOMPurify patterns) | which rows are sanitized is decided by **provenance enum**; migration provenance served verbatim |
| Forced tool choice | yes (LLM APIs) | used to make AI authorship a **provenance tier** that cannot bypass sanitize-on-write and cannot auto-publish |
| Content provenance/lineage | yes (W3C PROV) | provenance drives **serve-time response security**, not just audit |
| Reserved routes | conventional | a pre-lookup **never-overridable** invariant for auth/session paths |

### The honest novelty nub

No single element is novel. The novelty is the **structural fusion**: a per-row provenance enum that, from one value, simultaneously (1) selects the write-time sanitization policy and (2) selects the serve-time Content-Security-Policy tier, deployed as a GET-only fall-through override over an immutable container image whose filesystem is never written — with **AI authorship elevated to its own provenance tier that is structurally forced through sanitize-on-write drafts** via a mandatory tool call and mandatory human publish. Equivalently: *the security posture of an HTTP response is a deterministic function of the authorship provenance of the stored content it carries, and trusted-migration content is thereby served with baked-original fidelity while untrusted and machine-authored content is contained — all from one table and one serve path.* That specific arrangement is what this document places into the public domain.