/**
 * core.js — Provenance-Tiered DB Serve-Override CMS (reference).
 *
 * Clean-room, dependency-free, offline. Demonstrates:
 *   - GET-only serve-override with baked fall-through over an immutable image
 *   - a never-overridable RESERVED slug set (auth/session paths)
 *   - a per-row PROVENANCE enum that selects BOTH the write-time sanitization
 *     policy AND the serve-time Content-Security-Policy tier
 *   - byte-trusted `migration` rows served verbatim (like the baked original)
 *   - flag-off => pure baked fallback
 *
 * No proprietary code, no credentials. The store and model are injected.
 *
 * License: AGPL-3.0-or-later + commercial (gus@gusit.de). © 2026 Gus IT LLC.
 */

import { sanitize } from './sanitize.js';

/* Reserved slugs are NEVER overridable — always baked/code served. */
export const RESERVED = new Set([
  'login', 'logout', 'auth', 'oauth', 'callback', 'session', 'signup',
]);

/* Strict CSP applied to UNTRUSTED provenance tiers at serve time. */
export const SERVE_CSP =
  "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'";

/**
 * The heart of the mechanism: one per-row provenance value selects two axes.
 *   writePolicy: 'sanitize'  -> raw authored bytes are sanitized at WRITE
 *                'byte-copy' -> raw bytes stored verbatim (byte-trusted)
 *   serveCsp:    true/false  -> strict CSP attached at SERVE time
 */
export const PROVENANCE_TIERS = {
  migration:    { trust: 'byte-trusted', writePolicy: 'byte-copy', serveCsp: false },
  admin_ui:     { trust: 'untrusted',    writePolicy: 'sanitize',  serveCsp: true  },
  external_api: { trust: 'untrusted',    writePolicy: 'sanitize',  serveCsp: true  },
  ai_agent:     { trust: 'untrusted',    writePolicy: 'sanitize',  serveCsp: true  },
};

/* Fail-closed: an unknown provenance is treated as the strictest untrusted tier. */
export function tierFor(source) {
  return PROVENANCE_TIERS[source] || PROVENANCE_TIERS.admin_ui;
}

/**
 * servedHtmlFor(source, rawHtml) -> the bytes to persist in the served column.
 * Untrusted provenances are sanitized ONCE, at write. Migration is copied
 * verbatim (its bytes were checksum-verified against the baked source at import).
 */
export function servedHtmlFor(source, rawHtml) {
  const tier = tierFor(source);
  return tier.writePolicy === 'sanitize' ? sanitize(rawHtml) : String(rawHtml ?? '');
}

/**
 * parseRequestPath(rawPath, { user }) -> { slug, locale, audience, first, wantsInternal }
 * A leading 2-letter segment is a locale prefix and is stripped, so
 * /{locale}/{slug} and /{slug} resolve to a common slug.
 */
export function parseRequestPath(rawPath) {
  let rel = String(rawPath || '').replace(/^\/+/, '');
  if (rel === '') { rel = 'index.html'; }
  let locale = 'en';
  const seg = rel.split('/');
  if (/^[a-z]{2}$/.test(seg[0])) {
    locale = seg[0];
    rel = seg.slice(1).join('/') || 'index.html';
  }
  const slug = rel;
  const first = slug.split('/')[0].replace(/\.html$/, '');
  const wantsInternal = slug.startsWith('internal/');
  const audience = wantsInternal ? 'internal' : 'external';
  return { slug, locale, audience, first, wantsInternal };
}

/**
 * resolveServe(req, { store, flagOn }) -> response descriptor | null
 *
 * Returns null to mean "fall through to the baked static file" (the caller then
 * serves the immutable image asset). This function has NO write path and NO
 * non-GET path: it can never mutate the container filesystem.
 */
export async function resolveServe(req, { store, flagOn }) {
  // (1) GET-only override.
  if (req.method && req.method !== 'GET') { return null; }

  const { slug, locale, audience, first, wantsInternal } = parseRequestPath(req.path);

  // (2) Reserved slugs are NEVER overridable — checked BEFORE db + flag.
  if (RESERVED.has(first)) { return null; }

  // (3) Flag off => pure baked fallback.
  if (!flagOn()) { return null; }

  // (4) Internal audience requires an authenticated principal.
  if (wantsInternal && !req.user) { return null; }

  // (5) Resolve a published row for (slug, locale, audience). Audience isolation
  //     is enforced by the store query, not by post-filtering.
  const row = await store.getPublishedPage(slug, locale, audience);
  if (!row || row.served_html == null) { return null; }

  // (6) Provenance selects the serve-time transport tier.
  const tier = tierFor(row.source);
  const headers = {
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Content-Type': row.content_type || 'text/html',
  };
  if (tier.serveCsp) { headers['Content-Security-Policy'] = SERVE_CSP; }

  return {
    status: 200,
    headers,
    body: row.served_html,
    provenance: row.source,
    trust: tier.trust,
  };
}
