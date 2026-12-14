import Tab = chrome.tabs.Tab
import HistoryItem = chrome.history.HistoryItem
import BookmarkTreeNode = chrome.bookmarks.BookmarkTreeNode

/**
 * Sub-panels that a browser action can open instead of running immediately.
 */
export type BrowserActionPanel = 'move-tabs-to-window' | 'move-tabs-to-position'

/**
 * Represents a browser action that can be performed, e.g., "Open Settings".
 */
export interface BrowserAction {
  /** The display name of the action. */
  name: string
  /** The function to execute when the action is triggered. */
  action: () => Promise<void>
  /**
   * When set, selecting this action opens the named sub-panel instead of
   * running `action` and closing the popup.
   */
  panel?: BrowserActionPanel
  /**
   * Extra words the fuzzy search matches on, for actions whose name does not
   * contain the word people reach for (e.g. "first" for the position picker).
   */
  keywords?: string[]
  /**
   * Fuse score of the match against the query (0 is perfect, 1 no match), set
   * by the search. Unset while the query is empty.
   */
  score?: number
}

/** Which stage of the command palette is currently on screen. */
export type PaletteMode =
  | { readonly kind: 'search' }
  | { readonly kind: 'move'; readonly tabs: Tab[] }
  | { readonly kind: 'position'; readonly tabs: Tab[] }

/**
 * A row in the "move tabs to position" sub-panel. Positions follow Chrome's
 * Ctrl/Cmd+1..9 shortcuts: 1..8 are absolute slots (pinned tabs included) and
 * 9 is always the last tab.
 */
export interface PositionTarget {
  /** 1..8 for that slot, or `LAST_TAB_POSITION` (9) for the last tab. */
  readonly position: number
  /** Title of the tab currently sitting in that slot. */
  readonly tabTitle: string
  /** Favicon of the tab currently sitting in that slot. Can be empty. */
  readonly faviconUrl: string
  /** True when the tab in that slot is one of the tabs being moved. */
  readonly isMovingTab: boolean
  /** Whether landing there pins or unpins the moved tabs, or neither. */
  readonly pinChange: 'pin' | 'unpin' | null
}

/**
 * A destination shown in the "move tabs to another window" sub-panel.
 */
export interface MoveTarget {
  /** `new-window` is the synthetic first entry; `window` wraps an open window. */
  readonly kind: 'new-window' | 'window'
  /** The `chrome.windows.Window` id, or null for the new-window entry. */
  readonly windowId: number | null
  /** Primary row text: the window's active tab title, or "New window". */
  readonly label: string
  /** Secondary row text, e.g. "5 tabs · GitHub, Gmail, Docs". */
  readonly subtitle: string
  /** Favicon of the window's active tab. Empty for the new-window entry. */
  readonly faviconUrl: string
  /**
   * Every tab title in the window. Kept as an array because Fuse indexes array
   * values element-wise, so a window matches on any tab it contains.
   */
  readonly tabTitles: string[]
  /** Every tab URL in the window, indexed the same way as `tabTitles`. */
  readonly tabUrls: string[]
}

/**
 * Represents a generic search result item, which could be a tab, history entry, or bookmark.
 */
export interface SearchResult {
  /** The display name or title of the search result. */
  name: string
  /** The URL associated with the search result. */
  url: string
  /** The URL of the favicon for the search result. Can be empty. */
  faviconUrl: string

  /** Optional Chrome Tab object if the result is an open tab. */
  tab?: Tab
  /** Optional Chrome HistoryItem object if the result is from browsing history. */
  history?: HistoryItem
  /** Optional Chrome BookmarkTreeNode object if the result is a bookmark. */
  bookmark?: BookmarkTreeNode
  /**
   * Fuse score of the match against the query (0 is perfect, 1 no match).
   * Unset when the result was not ranked by Fuse, like history, which Chrome
   * orders itself.
   */
  score?: number
}

/**
 * Represents the combined set of results from all search categories (actions, tabs, bookmarks, history).
 */
/** The groups of search results, by their key in `CombinedResults`. */
export type ResultGroup = 'actions' | 'tabs' | 'bookmarks' | 'history'

export interface CombinedResults {
  /** Array of browser actions matching the search query. */
  actions: BrowserAction[]
  /** Array of open tabs matching the search query. */
  tabs: SearchResult[]
  /** Array of bookmarks matching the search query. */
  bookmarks: SearchResult[]
  /** Array of browsing history items matching the search query. */
  history: SearchResult[]
}
