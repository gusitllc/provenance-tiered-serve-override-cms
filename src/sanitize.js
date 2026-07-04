/**
 * sanitize.js — illustrative sanitize-on-write for the reference.
 *
 * DOM-free, dependency-free scrubber. NOT production-grade: a real deployment
 * uses a vetted allow-list HTML sanitizer, and the strict serve-time CSP on
 * untrusted provenance tiers is the primary XSS barrier. The point demonstrated
 * here is only that UNTRUSTED provenance is sanitized ONCE, at write, into a
 * separate served column.
 *
 * License: AGPL-3.0-or-later + commercial (gus@gusit.de). © 2026 Gus IT LLC.
 */

import crypto from 'node:crypto';

const DANGEROUS_TAGS = ['script', 'style', 'iframe', 'object', 'embed', 'link', 'meta', 'base'];

/** sanitize(html) -> safe html string (never throws; null/undefined -> ''). */
export function sanitize(html) {
  if (html == null) { return ''; }
  let out = String(html);

  // Remove dangerous element blocks (open+close) and self-closing variants.
  for (const tag of DANGEROUS_TAGS) {
    out = out.replace(new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi'), '');
    out = out.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), '');
  }

  // Strip inline event handlers: on*="..." / on*='...' / on*=value
  out = out.replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, '');
  out = out.replace(/\son[a-z]+\s*=\s*'[^']*'/gi, '');
  out = out.replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, '');

  // Neutralize script/data URIs in attributes.
  out = out.replace(/(href|src|xlink:href)\s*=\s*"(\s*(javascript|vbscript|data):[^"]*)"/gi, '$1="#"');
  out = out.replace(/(href|src|xlink:href)\s*=\s*'(\s*(javascript|vbscript|data):[^']*)'/gi, "$1='#'");

  return out;
}

/** sha256(text) -> hex digest (served-byte checksum). */
export function sha256(text) {
  return crypto.createHash('sha256').update(String(text ?? ''), 'utf8').digest('hex');
}

export default { sanitize, sha256 };
