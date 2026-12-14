import Fuse, { type IFuseOptions } from 'fuse.js'

// Common Fuse.js properties (non-generic parts)
const COMMON_FUSE_PROPERTIES = {
  isCaseSensitive: false,
  threshold: 0.45,
  ignoreLocation: true,
  includeScore: true,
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
 * Fuzzy search that ranks results matching every word of the query first.
 *
 * Fuse matches the whole query as one string, so the gap between words costs
 * as much as a typo: "move tab" scores "Close tabs" (two letters off) above
 * "Move current tab" (eight letters skipped). This keeps exactly the results
 * plain fuzzy search finds, in its order, and only moves the ones where each
 * word fuzzily matches some key to the front.
 * @param list The list of items to search.
 * @param keys The keys to search on.
 * @param query The search text.
 * @returns The matching items, best first, each with its Fuse score (0 is a
 *   perfect match). An item matching every word gets the better of its
 *   whole-query and per-word scores.
 */
export function searchAllWordsFirst<T>(
  list: ReadonlyArray<T>,
  keys: string[],
  query: string,
): { item: T; score: number }[] {
  const results = createFuseInstance<T>(list, keys)
    .search(query)
    .map((result) => ({ item: result.item, score: result.score ?? 1 }))
  const words = query.trim().split(/\s+/)
  if (words.length < 2) {
    return results
  }

  // A logical query matches each word on its own; the leaves stay fuzzy.
  const allWordsScores = new Map(
    createFuseInstance<T>(list, keys)
      .search({
        $and: words.map((word) => ({
          $or: keys.map((key) => ({ [key]: word })),
        })),
      })
      .map((result) => [result.item, result.score ?? 1]),
  )
  return [
    ...results
      .filter((result) => allWordsScores.has(result.item))
      .map((result) => ({
        item: result.item,
        score: Math.min(result.score, allWordsScores.get(result.item)!),
      })),
    ...results.filter((result) => !allWordsScores.has(result.item)),
  ]
}
