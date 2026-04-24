/**
 * Decodes common HTML entities in a string and normalises typography.
 * - Numeric entities:  &#8217; → '   &#8220; → "   etc.
 * - Named entities:    &amp; &lt; &gt; &quot; &apos;
 * - Em / en dashes:   — –  →  -
 */
export const decodeHtml = (html: string): string =>
  html
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[—–]/g, '-');
