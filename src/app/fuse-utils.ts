import Fuse, { type IFuseOptions } from 'fuse.js'

// Common Fuse.js properties (non-generic parts)
const COMMON_FUSE_PROPERTIES = {
  isCaseSensitive: false,
  threshold: 0.45,
  ignoreLocation: true,
}

/**
 * Creates a new Fuse.js instance with common options.
 * @param list The list of items to search.
 * @param keys The keys to search on.
 * @returns A new Fuse.js instance.
 */
export function createFuseInstance<T>(
  list: ReadonlyArray<T>,
  keys: string[],
): Fuse<T> {
  const options: IFuseOptions<T> = {
    ...COMMON_FUSE_PROPERTIES,
    keys,
  }
  return new Fuse(list, options)
}

/**
 * Fuse score (0 is a perfect match, 1 no match at all) above which
 * `searchAllWordsFirst` drops a match. Fuse's own `threshold` only bounds the
 * typo ratio of the best-matching stretch, so 0.45 lets a five-letter query
 * through with two letters wrong: "tesla" matched "Close duplica[te ta]b[s]".
 * Measured on the browser actions (field norm off), real matches including
 * one-letter typos ("dupe", "pinn", "coyp", "keybaord") score 0.50 or less,
 * and unrelated site names ("tesla", "gmail", "cal", "chase", "weather")
 * score 0.58 or more.
 */
export const MAX_ACTION_MATCH_SCORE = 0.5

/**
 * Fuzzy search for short command names, such as the browser actions, that
 * keeps only close matches and ranks those matching every word of the query
 * first.
 *
 * Fuse matches the whole query as one string, so the gap between words costs
 * as much as a typo: "move tab" scores "Close tabs" (two letters off) above
 * "Move current tab" (eight letters skipped). Items where each word on its own
 * closely matches some key therefore come first, then the remaining close
 * matches of the whole query, in Fuse's order.
 *
 * Field norm is off so the score reflects how well the query matches, not how
 * long the name is, which keeps one cutoff valid for every action.
 * @param list The list of items to search.
 * @param keys The keys to search on.
 * @param query The search text.
 * @param maxScore Matches scoring above this are dropped.
 * @returns The matching items, best first.
 */
export function searchAllWordsFirst<T>(
  list: ReadonlyArray<T>,
  keys: string[],
  query: string,
  maxScore = MAX_ACTION_MATCH_SCORE,
): T[] {
  const fuse = new Fuse(list, {
    ...COMMON_FUSE_PROPERTIES,
    keys,
    includeScore: true,
    ignoreFieldNorm: true,
  })
  const closeMatches = (pattern: string): T[] =>
    fuse
      .search(pattern)
      .filter((result) => (result.score ?? 1) <= maxScore)
      .map((result) => result.item)

  const results = closeMatches(query)
  const words = query.trim().split(/\s+/)
  if (words.length < 2) {
    return results
  }

  // A logical query scores all words together, which can hide one poor word
  // behind good ones ("tesla car"), so each word must also match closely on
  // its own. The logical query only supplies the order.
  const closeMatchesPerWord = words.map((word) => new Set(closeMatches(word)))
  const allWords = fuse
    .search({
      $and: words.map((word) => ({
        $or: keys.map((key) => ({ [key]: word })),
      })),
    })
    .map((result) => result.item)
    .filter((item) => closeMatchesPerWord.every((set) => set.has(item)))
  const allWordsSet = new Set(allWords)
  return [...allWords, ...results.filter((item) => !allWordsSet.has(item))]
}
