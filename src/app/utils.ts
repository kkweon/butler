import {
  SearchResult,
  BrowserAction,
  CombinedResults,
  ResultGroup,
} from './models'

export function filterUniqueValues(results: SearchResult[]): SearchResult[] {
  const set = new Set()
  return results.filter((result: SearchResult) => {
    if (set.has(result.url)) {
      return false
    }
    set.add(result.url)
    return true
  })
}

export function isBrowserAction(
  result: SearchResult | BrowserAction,
): result is BrowserAction {
  return (result as BrowserAction).action !== undefined
}

/** The order of the result groups when no score tells them apart. */
export const DEFAULT_RESULT_GROUP_ORDER: readonly ResultGroup[] = [
  'actions',
  'tabs',
  'bookmarks',
  'history',
]

/**
 * Orders the result groups by their best match, so the row on top, which
 * Enter picks, is the closest match of all: for "tesla" the Tesla tab
 * (score 0.007) comes before "Close duplicate tabs" (0.77). Groups without a
 * score, like history, follow the scored ones, and ties keep
 * `DEFAULT_RESULT_GROUP_ORDER`.
 * @param results The results of one query.
 * @returns Every group, in display order.
 */
export function orderResultGroups(results: CombinedResults): ResultGroup[] {
  const bestScore = (group: ResultGroup): number =>
    Math.min(
      ...results[group].map(
        (result: SearchResult | BrowserAction) =>
          result.score ?? Number.POSITIVE_INFINITY,
      ),
    )
  const bestScores = new Map(
    DEFAULT_RESULT_GROUP_ORDER.map((group) => [group, bestScore(group)]),
  )
  // Array.prototype.sort is stable, so equal scores keep the default order.
  return [...DEFAULT_RESULT_GROUP_ORDER].sort((a, b) => {
    const scoreA = bestScores.get(a)!
    const scoreB = bestScores.get(b)!
    return scoreA === scoreB ? 0 : scoreA < scoreB ? -1 : 1
  })
}

/**
 * Normalizes a URL by removing query strings and hash fragments.
 * Used for identifying duplicate tabs based on their base URL.
 * @param url The URL to normalize
 * @returns The normalized URL without query strings and fragments, or empty string if invalid
 */
export function normalizeUrl(url: string | undefined): string {
  if (!url) {
    return ''
  }

  try {
    const urlObj = new URL(url)
    // Return protocol + hostname + pathname (no search params or hash)
    return `${urlObj.protocol}//${urlObj.hostname}${urlObj.pathname}`
  } catch (error) {
    // If URL parsing fails, return the original URL
    return url
  }
}

/**
 * Extracts the hostname from a URL, used as a display fallback when a tab has
 * no title.
 * @param url The URL to read
 * @returns The hostname, or an empty string when the URL is missing or invalid
 */
export function hostnameOf(url: string | undefined): string {
  if (!url) {
    return ''
  }

  try {
    return new URL(url).hostname
  } catch (error) {
    return ''
  }
}

/** Chrome's Ctrl/Cmd+9 jumps to the last tab, not the ninth one. */
export const LAST_TAB_POSITION = 9

/**
 * How to carry out a "move to position" request: the pin flips to apply first,
 * then the two moves that place the block. The moves are split by pinned state
 * because Chrome clamps a pinned tab to the pinned block and an unpinned tab
 * to after it, so a single mixed `tabs.move` can land tabs in the wrong place.
 */
export interface TabPositionPlan {
  /** Index the first moved tab lands on (0-based, pinned tabs included). */
  readonly startIndex: number
  /** Moved tabs that must become pinned. */
  readonly pinIds: number[]
  /** Moved tabs that must become unpinned. */
  readonly unpinIds: number[]
  /** Moved tabs that end up pinned, in final order; they go first. */
  readonly pinnedIds: number[]
  /** Moved tabs that end up unpinned, in final order; they follow. */
  readonly unpinnedIds: number[]
}

/**
 * Lists the positions the sub-panel offers for moving `movingCount` tabs in a
 * window of `windowTabCount` tabs: every distinct slot from #1 up to #8, plus
 * #9 (last). Slots past the point where the block would already touch the end
 * are dropped, since they would duplicate "last".
 */
export function availableTabPositions(
  windowTabCount: number,
  movingCount: number,
): number[] {
  const slotCount = Math.min(
    LAST_TAB_POSITION - 1,
    Math.max(0, windowTabCount - movingCount),
  )
  return [
    ...Array.from({ length: slotCount }, (_, i) => i + 1),
    LAST_TAB_POSITION,
  ]
}

/**
 * Plans moving `movingTabIds` so the first of them sits where Chrome's
 * Ctrl/Cmd+`position` would land ("what you see is what you get").
 *
 * Chrome keeps pinned tabs as a prefix of the strip, so the target slot decides
 * the pinned state: a block that lands before a remaining pinned tab must be
 * pinned, one that lands after a remaining unpinned tab must be unpinned. At
 * the boundary between the two regions either state is valid, and each tab
 * keeps its own. That is always consistent, because a selection in index
 * order already lists its pinned tabs first.
 *
 * @param windowTabs Every tab of the window the tabs are moving within.
 * @param movingTabIds The tabs to move; ids not in `windowTabs` are ignored.
 * @param position 1..8 for that slot, or `LAST_TAB_POSITION` for the last tab.
 * @returns The plan, or null when none of the tabs are in the window.
 */
export function planTabPositionMove(
  windowTabs: chrome.tabs.Tab[],
  movingTabIds: number[],
  position: number,
): TabPositionPlan | null {
  const movingIdSet = new Set(movingTabIds)
  const ordered = [...windowTabs].sort((a, b) => a.index - b.index)
  const moving = ordered.filter((tab) => movingIdSet.has(tab.id))
  if (moving.length === 0) {
    return null
  }

  const rest = ordered.filter((tab) => !movingIdSet.has(tab.id))
  const restPinnedCount = rest.filter((tab) => tab.pinned).length
  const lastStart = rest.length
  const startIndex =
    position >= LAST_TAB_POSITION
      ? lastStart
      : Math.min(Math.max(position - 1, 0), lastStart)

  const finalPinned = (tab: chrome.tabs.Tab): boolean => {
    if (startIndex < restPinnedCount) {
      return true
    }
    if (restPinnedCount < startIndex) {
      return false
    }
    return !!tab.pinned
  }

  return {
    startIndex,
    pinIds: moving
      .filter((tab) => !tab.pinned && finalPinned(tab))
      .map((tab) => tab.id),
    unpinIds: moving
      .filter((tab) => tab.pinned && !finalPinned(tab))
      .map((tab) => tab.id),
    pinnedIds: moving.filter((tab) => finalPinned(tab)).map((tab) => tab.id),
    unpinnedIds: moving.filter((tab) => !finalPinned(tab)).map((tab) => tab.id),
  }
}
