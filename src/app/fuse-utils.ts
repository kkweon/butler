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
 * @returns The matching items, best first.
 */
export function searchAllWordsFirst<T>(
  list: ReadonlyArray<T>,
  keys: string[],
  query: string,
): T[] {
  const results = createFuseInstance<T>(list, keys)
    .search(query)
    .map((result) => result.item)
  const words = query.trim().split(/\s+/)
  if (words.length < 2) {
    return results
  }

  // A logical query matches each word on its own; the leaves stay fuzzy.
  const matchesAllWords = new Set(
    createFuseInstance<T>(list, keys)
      .search({
        $and: words.map((word) => ({
          $or: keys.map((key) => ({ [key]: word })),
        })),
      })
      .map((result) => result.item),
  )
  return [
    ...results.filter((item) => matchesAllWords.has(item)),
    ...results.filter((item) => !matchesAllWords.has(item)),
  ]
}
