import {
  availableTabPositions,
  LAST_TAB_POSITION,
  planTabPositionMove,
  normalizeUrl,
  filterUniqueValues,
  hostnameOf,
  isBrowserAction,
  orderResultGroups,
} from './utils'
import { SearchResult, BrowserAction, CombinedResults } from './models'

describe('Utils', () => {
  describe('orderResultGroups', () => {
    const action = (score?: number): BrowserAction => ({
      name: 'Action',
      action: async () => {},
      score,
    })
    const result = (score?: number): SearchResult => ({
      name: 'Result',
      url: 'https://example.com',
      faviconUrl: '',
      score,
    })
    const results = (
      overrides: Partial<CombinedResults> = {},
    ): CombinedResults => ({
      actions: [],
      tabs: [],
      bookmarks: [],
      history: [],
      ...overrides,
    })

    it('keeps the default order without scores', () => {
      expect(
        orderResultGroups(
          results({
            actions: [action()],
            tabs: [result()],
            bookmarks: [result()],
            history: [result()],
          }),
        ),
      ).toEqual(['actions', 'tabs', 'bookmarks', 'history'])
    })

    it('puts the group with the best match first', () => {
      expect(
        orderResultGroups(
          results({
            actions: [action(0.77)],
            tabs: [result(0.5), result(0.007)],
            bookmarks: [result(0.2)],
          }),
        ),
      ).toEqual(['tabs', 'bookmarks', 'actions', 'history'])
    })

    it('keeps the default order on a tie', () => {
      expect(
        orderResultGroups(
          results({ actions: [action(0.1)], tabs: [result(0.1)] }),
        ).slice(0, 2),
      ).toEqual(['actions', 'tabs'])
    })

    it('puts unscored history after every scored group', () => {
      expect(
        orderResultGroups(
          results({ history: [result()], bookmarks: [result(0.9)] }),
        ).indexOf('history'),
      ).toBeGreaterThan(
        orderResultGroups(
          results({ history: [result()], bookmarks: [result(0.9)] }),
        ).indexOf('bookmarks'),
      )
    })
  })

  describe('normalizeUrl', () => {
    it('should remove query strings from URL', () => {
      const url = 'https://example.com/path?q=search&tab=1'
      const normalized = normalizeUrl(url)
      expect(normalized).toBe('https://example.com/path')
    })

    it('should remove hash fragments from URL', () => {
      const url = 'https://example.com/path#section1'
      const normalized = normalizeUrl(url)
      expect(normalized).toBe('https://example.com/path')
    })

    it('should remove both query strings and hash fragments', () => {
      const url = 'https://example.com/path?q=search#section1'
      const normalized = normalizeUrl(url)
      expect(normalized).toBe('https://example.com/path')
    })

    it('should handle URLs without query strings or fragments', () => {
      const url = 'https://example.com/path'
      const normalized = normalizeUrl(url)
      expect(normalized).toBe('https://example.com/path')
    })

    it('should handle root URLs', () => {
      const url = 'https://example.com'
      const normalized = normalizeUrl(url)
      expect(normalized).toBe('https://example.com/')
    })

    it('should handle URLs with different protocols', () => {
      const url = 'http://example.com/path?q=test'
      const normalized = normalizeUrl(url)
      expect(normalized).toBe('http://example.com/path')
    })

    it('should return empty string for undefined URL', () => {
      const normalized = normalizeUrl(undefined)
      expect(normalized).toBe('')
    })

    it('should return empty string for empty URL', () => {
      const normalized = normalizeUrl('')
      expect(normalized).toBe('')
    })

    it('should return original URL for invalid URLs', () => {
      const invalidUrl = 'not-a-valid-url'
      const normalized = normalizeUrl(invalidUrl)
      expect(normalized).toBe(invalidUrl)
    })

    it('should handle URLs with subdomains', () => {
      const url = 'https://subdomain.example.com/path?query=value#fragment'
      const normalized = normalizeUrl(url)
      expect(normalized).toBe('https://subdomain.example.com/path')
    })
  })

  describe('filterUniqueValues', () => {
    it('should filter out duplicate URLs', () => {
      const results: SearchResult[] = [
        {
          name: 'Tab 1',
          url: 'https://example.com',
          faviconUrl: '',
          tab: {} as any,
        },
        {
          name: 'Tab 2',
          url: 'https://example.com',
          faviconUrl: '',
          tab: {} as any,
        },
        {
          name: 'Tab 3',
          url: 'https://different.com',
          faviconUrl: '',
          tab: {} as any,
        },
      ]

      const filtered = filterUniqueValues(results)
      expect(filtered.length).toBe(2)
      expect(filtered[0].url).toBe('https://example.com')
      expect(filtered[1].url).toBe('https://different.com')
    })
  })

  describe('isBrowserAction', () => {
    it('should return true for BrowserAction objects', () => {
      const action: BrowserAction = {
        name: 'Test Action',
        action: async () => {},
      }

      expect(isBrowserAction(action)).toBe(true)
    })

    it('should return false for SearchResult objects', () => {
      const result: SearchResult = {
        name: 'Test Result',
        url: 'https://example.com',
        faviconUrl: '',
      }

      expect(isBrowserAction(result)).toBe(false)
    })
  })

  describe('hostnameOf', () => {
    it('should extract the hostname from a URL', () => {
      expect(hostnameOf('https://github.com/kkweon/butler')).toBe('github.com')
    })

    it('should keep subdomains', () => {
      expect(hostnameOf('https://jira.example.com/browse/ABC-1')).toBe(
        'jira.example.com',
      )
    })

    it('should handle chrome:// URLs', () => {
      expect(hostnameOf('chrome://extensions')).toBe('extensions')
    })

    it('should return an empty string for a missing URL', () => {
      expect(hostnameOf(undefined)).toBe('')
      expect(hostnameOf('')).toBe('')
    })

    it('should return an empty string for an unparseable URL', () => {
      expect(hostnameOf('not a url')).toBe('')
    })
  })

  describe('availableTabPositions', () => {
    it('should offer #1..#8 and last in a large window', () => {
      expect(availableTabPositions(20, 1)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    })

    it('should drop slots that would duplicate last', () => {
      expect(availableTabPositions(5, 1)).toEqual([1, 2, 3, 4, 9])
      expect(availableTabPositions(5, 3)).toEqual([1, 2, 9])
    })

    it('should offer only last when every tab moves', () => {
      expect(availableTabPositions(3, 3)).toEqual([LAST_TAB_POSITION])
    })
  })

  describe('planTabPositionMove', () => {
    const tabs = (pinnedFlags: boolean[]) =>
      pinnedFlags.map(
        (pinned, i) => ({ id: i + 1, index: i, pinned }) as chrome.tabs.Tab,
      )

    it('should return null when no moving tab is in the window', () => {
      expect(planTabPositionMove(tabs([false]), [9], 1)).toBeNull()
    })

    it('should ignore the order the window tabs come in', () => {
      const shuffled = tabs([false, false, false]).reverse()

      expect(planTabPositionMove(shuffled, [3], 1)?.startIndex).toBe(0)
    })

    it('should clamp a slot past the end to the last start', () => {
      expect(
        planTabPositionMove(tabs([false, false]), [1], 8)?.startIndex,
      ).toBe(1)
    })

    it('should list pinned tabs before unpinned ones in the block', () => {
      const plan = planTabPositionMove(tabs([true, false, false]), [1, 2], 9)

      // Landing after an unpinned tab unpins the whole block.
      expect(plan).toEqual({
        startIndex: 1,
        pinIds: [],
        unpinIds: [1],
        pinnedIds: [],
        unpinnedIds: [1, 2],
      })
    })

    it('should keep each state when the block lands on the boundary', () => {
      const plan = planTabPositionMove(
        tabs([true, true, false, false]),
        [2, 3],
        2,
      )

      expect(plan).toEqual({
        startIndex: 1,
        pinIds: [],
        unpinIds: [],
        pinnedIds: [2],
        unpinnedIds: [3],
      })
    })

    it('should keep a tab that is all-pinned window pinned at last', () => {
      const plan = planTabPositionMove(tabs([true, true, true]), [1], 9)

      expect(plan?.unpinIds).toEqual([])
      expect(plan?.startIndex).toBe(2)
    })
  })
})
