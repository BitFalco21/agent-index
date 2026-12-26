/** Turns text written by strangers into text that is safe to show to people and to hand to agents. */

// Control, zero-width and bidirectional characters can hide instructions from human reviewers.
const INVISIBLE = /[\p{Default_Ignorable_Code_Point}\u0000-\u0008\u000B-\u001F\u007F-\u009F\uFFF9-\uFFFB]/gu;
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u20E3]/gu;

export const MAX_DESCRIPTION = 260;

export function stripInvisible(text: string): string {
  return text.replace(INVISIBLE, '');
}

/** Many projects describe themselves twice, in Chinese and in English. */
function keepEnglish(text: string): string {
  if (nonLatinShare(text) < 0.05) return text;
  const rest = text.replace(
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303F\uFF00-\uFFEF]+(?:[\w\s/+.-]{0,12}[\p{Script=Han}\u3000-\u303F\uFF00-\uFFEF]+)*/gu,
    ' ',
  );
  return rest.replace(/[^\p{L}]/gu, '').length >= 35 ? rest : text;
}

/** Repeats until nothing changes, because removing one piece of markup can complete another. */
function stripMarkup(text: string): string {
  const stripped = text
    .replace(/<[^>]{0,200}>/g, ' ')
    .replace(/:[a-z0-9_+-]{2,40}:/g, ' ')
    .replace(EMOJI, ' ')
    .replace(/[*`]+/g, '')
    .replace(/\[([^\]]{1,120})\]\([^)]{1,300}\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ');
  return stripped === text ? text : stripMarkup(stripped);
}

export function cleanDescription(raw: string): string {
  const plain = keepEnglish(stripInvisible(raw.replace(/[\t\n\r]+/g, ' ')))
    .replace(/[、，]/g, ', ')
    .replace(/。/g, '. ')
    .replace(/：/g, ': ')
    .replace(/（/g, ' (')
    .replace(/）/g, ') ');
  const text = stripMarkup(plain)
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])(?=\s|$)/g, '$1')
    .replace(/^[\s\-–—|:•·.,]+|[\s\-–—|:•·,]+$/g, '')
    .trim();
  const capitalized = text.replace(/^[a-z](?=[a-z]+ )/, (letter) => letter.toUpperCase());
  if (capitalized.length <= MAX_DESCRIPTION) return capitalized;
  const cut = capitalized.slice(0, MAX_DESCRIPTION - 1);
  const sentence = cut.lastIndexOf('. ');
  return sentence > 100 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:\s]+$/, '')}…`;
}

export function cleanHomepage(raw: string, repo: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (url.username || url.password || !url.hostname.includes('.')) return null;
    if (url.hostname === 'github.com' && url.pathname.toLowerCase().startsWith(`/${repo.toLowerCase()}`)) return null;
    // Square brackets could start a link or an image in the Markdown pages.
    return url.href.replace(/[[\]]/g, encodeURIComponent);
  } catch {
    return null;
  }
}

export function nonLatinShare(text: string): number {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return 0;
  return letters.filter((letter) => !/\p{Script=Latin}/u.test(letter)).length / letters.length;
}
