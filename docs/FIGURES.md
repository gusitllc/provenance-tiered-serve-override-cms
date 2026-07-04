## Figures

Illustrative diagrams for the disclosed mechanism. All figures are conceptual; column and schema names are illustrative.

### Figure 1 — Request lifecycle: GET-only override with baked fall-through

```mermaid
flowchart TD
  A[HTTP request] --> B{GET?}
  B -- no --> Z[baked static / REST API]
  B -- yes --> C[parse path → slug, locale, audience]
  C --> D{reserved slug?}
  D -- yes --> Z
  D -- no --> E{flag ON?}
  E -- no --> Z
  E -- yes --> F{internal && unauthenticated?}
  F -- yes --> Z
  F -- no --> G[query published row]
  G --> H{row?}
  H -- no --> Z
  H -- yes --> I[serve served-column + no-cache + conditional CSP]
```

**Caption.** The override is a chain of deny-to-fall-through gates in front of the read-only baked handlers. Order matters: reserved-slug and flag checks precede any database access, so security-critical routes and the disabled state never touch the overlay. The override has no non-GET and no write path, which is what structurally guarantees the container filesystem is never mutated.

### Figure 2 — Provenance drives two policy axes

```mermaid
flowchart LR
  P[row.source provenance] --> W{untrusted?}
  W -- admin_ui / external_api / ai_agent --> WA[write: sanitize-on-write] --> WB[serve: strict CSP]
  W -- migration byte-trusted --> MA[write: byte-copy verbatim] --> MB[serve: no added CSP]
```

**Caption.** A single per-row enum simultaneously selects the write-time content policy (sanitize vs. verbatim) and the serve-time transport policy (strict CSP vs. none). The two axes are consistent by design and give defense-in-depth: untrusted content is both stripped at write and constrained at serve. Byte-trusted migration content serves with the fidelity of the baked original it reproduces, so legitimate inline scripts keep working.

### Figure 3 — Forced-tool AI authoring lands as a sanitize-on-write draft

```mermaid
sequenceDiagram
  participant U as Requester
  participant S as Server
  participant L as LLM (injected)
  participant D as Store
  U->>S: author brief
  S->>L: completion(tools=[emit_page], tool_choice=FORCE)
  L-->>S: emit_page{title, html}
  S->>S: sanitize(html) → served column
  S->>D: upsert(source=ai_agent, status=draft)
  D-->>S: draft + version appended
  S-->>U: draft for human review
```

**Caption.** The model has no free-text return channel; it must call `emit_page`. Output is sanitized, stamped `ai_agent` (untrusted), and stored as a draft that never auto-publishes. Prompt-injection is contained by three independent layers: sanitize-on-write, strict serve-time CSP, and mandatory human publish.

### Figure 4 — Transactional write with append-only version audit

```mermaid
sequenceDiagram
  participant A as API (capability-gated)
  participant T as Transaction
  A->>T: BEGIN
  T->>T: upsert pages (served_html, checksum, status)
  T->>T: v = MAX(version)+1
  T->>T: INSERT page_versions (append-only)
  A->>T: COMMIT
```

**Caption.** The page row and its history row are written atomically. Versions are per-page monotonic and immutable; rollback appends a new version restoring a prior snapshot rather than rewriting history, yielding instant, non-destructive recovery and a tamper-evident authorship trail keyed by acting principal.

### Figure 5 — Data model

```mermaid
erDiagram
  PAGES ||--o{ PAGE_VERSIONS : appends
  PAGES {
    text id PK
    text slug
    text locale
    text audience
    text served_html
    text status
    text source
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

**Caption.** One `pages` row per `(slug, locale)`; audience isolation is enforced in SQL. `page_versions` is append-only. The single hot read is an indexed lookup on `(slug, locale, audience, status='published')`.