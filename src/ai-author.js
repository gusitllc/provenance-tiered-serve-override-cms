/**
 * ai-author.js — AI authoring as a FORCED-SANITIZE provenance tier.
 *
 * The model is CONSTRAINED to return page content ONLY through the `emit_page`
 * tool (tool_choice forces it). There is no free-text -> page path, so authored
 * HTML can never bypass sanitize-on-write. The completion function is INJECTED
 * (offline stub in example.js) — no real provider, no network, no credentials.
 *
 * License: AGPL-3.0-or-later + commercial (gus@gusit.de). © 2026 Gus IT LLC.
 */

export const EMIT_PAGE_TOOL = {
  type: 'function',
  function: {
    name: 'emit_page',
    description: 'Return the finished page as a title and a single HTML body. The ONLY way to return content.',
    parameters: {
      type: 'object',
      required: ['title', 'html'],
      properties: {
        title: { type: 'string' },
        html: { type: 'string', description: 'self-contained HTML body' },
      },
    },
  },
};

const SYSTEM_PROMPT =
  'You are a website author. Produce one accessible, on-brand page as HTML. '
  + 'No external scripts. Return via the emit_page tool only.';

/**
 * authorPage(input, { runChatCompletion }) -> { title, html }
 * `runChatCompletion` is injected (in production: the platform's single LLM
 * bridge, with the model resolved from policy — never hardcoded).
 */
export async function authorPage({ brief, slug, locale = 'en', audience = 'external' }, { runChatCompletion }) {
  const result = await runChatCompletion({
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: `Brief: ${brief}\nTarget: ${slug} (locale ${locale}, ${audience}).` },
    ],
    tools: [EMIT_PAGE_TOOL],
    tool_choice: { type: 'function', function: { name: 'emit_page' } },
    routeKey: 'site-studio-author',
  });

  const call = result?.tool_calls?.[0];
  if (call?.function?.name !== 'emit_page' || !call?.function?.arguments) {
    throw new Error('AI author did not return an emit_page tool call');
  }
  const { title, html } = JSON.parse(call.function.arguments);
  return { title, html };
}

export default { authorPage, EMIT_PAGE_TOOL };
