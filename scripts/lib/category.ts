import { CATEGORIES, type Category, isKeyOf } from '../../src/lib/taxonomy.ts';
import type { Candidate } from './candidate.ts';

export interface Review {
  /** `none` for a repository that is not a tool. */
  category: Category | 'none';
  /** Words people may search for that the project's own description lacks. Only well-known tools have them. */
  keywords: string[];
}

/** Reads `data/reviewed.tsv`: GitHub's permanent ID, the category, the name for people to read, and search words. */
export function parseReviews(text: string): Map<number, Review> {
  const reviews = new Map<number, Review>();
  for (const line of text.split('\n')) {
    if (!line) continue;
    const [id, category, , keywords = ''] = line.split('\t');
    if (!Number(id) || !(category === 'none' || isKeyOf(CATEGORIES, category))) throw new Error(`Bad review: ${line}`);
    reviews.set(Number(id), { category, keywords: keywords.split(' ').filter(Boolean) });
  }
  return reviews;
}

const stem = (word: string) => (word.length < 5 ? word : word.replace(/(?:ies|ing|ers|er|es|s|e|y)$/, ''));
const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((word) => word.length > 1)
    .map(stem);

/** The words that describe a project. Its name and description say more than its README. */
function features({ repo, description, topics, readme }: Candidate): Map<string, number> {
  const found = new Map<string, number>();
  const add = (words: string[], weight: number) => {
    for (const word of new Set(words)) found.set(word, (found.get(word) ?? 0) + weight);
  };
  const said = wordsOf(description);
  add(wordsOf(repo.split('/')[1] ?? ''), 1.5);
  add([...said, ...said.slice(1).map((word, i) => `${said[i]} ${word}`)], 1.5);
  add([...topics.flatMap(wordsOf), ...topics.map((topic) => `#${topic}`)], 1);
  add(wordsOf(readme.replace(/<[^<>]{0,400}>|\([^()]{0,400}\)/g, ' ').slice(0, 2500)), 0.4);
  return found;
}

const SMOOTHING = 0.05;

/**
 * Learns from the reviewed projects which words go with which category, and returns a function that
 * guesses the category of a new one (a naive Bayes classifier). On projects it has not seen, it
 * agrees with the review about three times in four.
 */
export function learnCategories(examples: Iterable<[Candidate, Category]>): (candidate: Candidate) => Category {
  const all = new Map<string, number>();
  const counts = new Map<Category, { words: Map<string, number>; total: number }>();
  let total = 0;
  for (const [candidate, category] of examples) {
    const count = counts.get(category) ?? { words: new Map<string, number>(), total: 0 };
    counts.set(category, count);
    for (const [word, weight] of features(candidate)) {
      all.set(word, (all.get(word) ?? 0) + weight);
      count.words.set(word, (count.words.get(word) ?? 0) + weight);
      count.total += weight;
      total += weight;
    }
  }
  const spread = SMOOTHING * all.size;
  return (candidate) => {
    let best: Category = 'frameworks';
    let bestScore = Number.NEGATIVE_INFINITY;
    const found = [...features(candidate)].filter(([word]) => all.has(word));
    for (const [category, count] of counts) {
      let score = 0;
      for (const [word, weight] of found) {
        const inside = count.words.get(word) ?? 0;
        const outside = (all.get(word) ?? 0) - inside;
        score +=
          weight *
          (Math.log((inside + SMOOTHING) / (count.total + spread)) -
            Math.log((outside + SMOOTHING) / (total - count.total + spread)));
      }
      if (score > bestScore) [best, bestScore] = [category, score];
    }
    return best;
  };
}
