import {
  TestBed,
  waitForAsync,
  ComponentFixture,
  fakeAsync,
  tick,
} from '@angular/core/testing'
import { AppComponent } from './app.component'
import { ReactiveFormsModule } from '@angular/forms'
import { MatIconModule } from '@angular/material/icon'
import { BrowserAnimationsModule } from '@angular/platform-browser/animations'
import { ChromeService } from './chrome.service'
import { ChromeSharedOptionsService } from './chrome-shared-options.service'
import { BrowserActionsService } from './browser-actions.service'
import { normalizeUrl } from './utils'
import { BrowserAction } from './models'
import { createFuseInstance } from './fuse-utils'

/**
 * Helper function to create mock Chrome tabs with only necessary properties
 * @param overrides - Partial tab properties to override defaults
 * @returns A mock Chrome tab object
 */
function createMockTab(
  overrides: Partial<chrome.tabs.Tab> = {},
): chrome.tabs.Tab {
  return {
    id: 1,
    index: 0,
    groupId: -1,
    pinned: false,
    highlighted: false,
    windowId: 1,
    active: false,
    incognito: false,
    selected: false,
    discarded: false,
    autoDiscardable: true,
    frozen: false,
    lastAccessed: 0,
    url: 'https://example.com/page',
    title: 'Mock Tab',
    ...overrides,
  }
}

describe('AppComponent', () => {
  let component: AppComponent
  let fixture: ComponentFixture<AppComponent>
  let mockChromeService: jasmine.SpyObj<ChromeService>
  let mockChromeSharedOptionsService: jasmine.SpyObj<ChromeSharedOptionsService>
  let mockBrowserActionsService: jasmine.SpyObj<BrowserActionsService>

  beforeEach(waitForAsync(() => {
    const chromeServiceSpy = jasmine.createSpyObj('ChromeService', [
      'tabsQuery',
      'historySearch',
      'getCurrentTab',
      'getCurrentWindow',
      'activateTab',
      'activateWindow',
      'tabsCreate',
      'tabsRemove',
      'openSettings',
      'sortTabsInAllWindows',
      'getCurrentActiveTab',
      'getHighlightedTabs',
      'copyToClipboard',
      'bookmarksSearch',
      'moveTabsToPosition',
      'toggleTabPin',
      'setTabsPinned',
      'getAllWindowsWithTabs',
      'moveTabsToWindow',
      'moveTabsToNewWindow',
    ])

    const chromeSharedOptionsServiceSpy = jasmine.createSpyObj(
      'ChromeSharedOptionsService',
      ['getOptions'],
    )

    const browserActionsServiceSpy = jasmine.createSpyObj(
      'BrowserActionsService',
      ['getBrowserActions', 'getBaseBrowserActions'],
    )

    // Set up default mock returns
    chromeSharedOptionsServiceSpy.getOptions.and.returnValue(
      Promise.resolve({
        includesTabs: true,
        includesHistory: true,
        includesBookmarks: true,
        searchHistoryStartDateInUnixEpoch: 0,
      }),
    )

    chromeServiceSpy.tabsQuery.and.returnValue(Promise.resolve([]))
    chromeServiceSpy.historySearch.and.returnValue(Promise.resolve([]))
    chromeServiceSpy.bookmarksSearch.and.returnValue(Promise.resolve([]))
    chromeServiceSpy.getHighlightedTabs.and.returnValue(Promise.resolve([]))
    chromeServiceSpy.getAllWindowsWithTabs.and.returnValue(Promise.resolve([]))
    chromeServiceSpy.moveTabsToWindow.and.returnValue(Promise.resolve())
    chromeServiceSpy.moveTabsToNewWindow.and.returnValue(Promise.resolve(5))
    chromeServiceSpy.moveTabsToPosition.and.returnValue(Promise.resolve())

    // Create real browser actions service instance to get actual actions
    const realBrowserActionsService = new BrowserActionsService(
      chromeServiceSpy,
    )

    // Mock browser actions service to return actual browser actions
    browserActionsServiceSpy.getBrowserActions.and.callFake(async () => {
      return await realBrowserActionsService.getBrowserActions()
    })
    browserActionsServiceSpy.getBaseBrowserActions.and.callFake(() => {
      return realBrowserActionsService.getBaseBrowserActions()
    })

    TestBed.configureTestingModule({
      imports: [
        AppComponent,
        ReactiveFormsModule,
        MatIconModule,
        BrowserAnimationsModule,
      ],
      providers: [
        { provide: ChromeService, useValue: chromeServiceSpy },
        {
          provide: ChromeSharedOptionsService,
          useValue: chromeSharedOptionsServiceSpy,
        },
        {
          provide: BrowserActionsService,
          useValue: browserActionsServiceSpy,
        },
      ],
      // No declarations for standalone components
    }).compileComponents()

    mockChromeService = TestBed.inject(
      ChromeService,
    ) as jasmine.SpyObj<ChromeService>
    mockChromeSharedOptionsService = TestBed.inject(
      ChromeSharedOptionsService,
    ) as jasmine.SpyObj<ChromeSharedOptionsService>
    mockBrowserActionsService = TestBed.inject(
      BrowserActionsService,
    ) as jasmine.SpyObj<BrowserActionsService>
  }))

  beforeEach(() => {
    fixture = TestBed.createComponent(AppComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create the app', () => {
    expect(component).toBeTruthy()
  })

  describe('Keyboard Navigation', () => {
    beforeEach(async () => {
      // ngOnInit is called, observables are set up.
      // We need to ensure `latestResults` has a known state for these tests.
      // Set searchInput to a value that would typically produce results.
      component.searchInput.setValue('test')
      // Setting the control directly does not mark the view dirty the way a
      // real keystroke does, so Angular 21 skips the refresh but still runs
      // its checkNoChanges pass and reports the stale binding as NG0100.
      fixture.changeDetectorRef.markForCheck()

      fixture.detectChanges()
      await fixture.whenStable()

      // Directly mock `latestResults` for predictable keyboard navigation tests.
      component['latestResults'] = {
        actions: [
          { name: 'Action 1', action: async () => {} },
          { name: 'Action 2', action: async () => {} },
        ], // 2 actions
        tabs: [
          {
            name: 'Tab 1',
            url: 'http://tab1.com',
            faviconUrl: '',
            tab: {} as any,
          },
        ], // 1 tab
        bookmarks: [
          {
            name: 'Bookmark 1',
            url: 'http://bookmark1.com',
            faviconUrl: '',
            bookmark: {} as any,
          },
        ], // 1 bookmark
        history: [
          {
            name: 'History 1',
            url: 'http://history1.com',
            faviconUrl: '',
            history: {} as any,
          },
        ], // 1 history item
      }
      // Total results: 2 + 1 + 1 + 1 = 5
    })

    it('should handle ArrowDown key to navigate results', () => {
      spyOn(component as any, 'navigateResults')
      const event = new KeyboardEvent('keydown', { key: 'ArrowDown' })
      spyOn(event, 'preventDefault')
      component.onKeyDown(event)

      expect(event.preventDefault).toHaveBeenCalled()
      expect((component as any).navigateResults).toHaveBeenCalledWith('down')
    })

    it('should handle ArrowUp key to navigate results', () => {
      spyOn(component as any, 'navigateResults')
      const event = new KeyboardEvent('keydown', { key: 'ArrowUp' })
      spyOn(event, 'preventDefault')
      component.onKeyDown(event)

      expect(event.preventDefault).toHaveBeenCalled()
      expect((component as any).navigateResults).toHaveBeenCalledWith('up')
    })

    it('should handle Tab key to navigate results down', () => {
      spyOn(component as any, 'navigateResults')
      const event = new KeyboardEvent('keydown', { key: 'Tab' })
      spyOn(event, 'preventDefault')
      component.onKeyDown(event)

      expect(event.preventDefault).toHaveBeenCalled()
      expect((component as any).navigateResults).toHaveBeenCalledWith('down')
    })

    it('should handle Shift+Tab key to navigate results up', () => {
      spyOn(component as any, 'navigateResults')
      const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true })
      spyOn(event, 'preventDefault')
      component.onKeyDown(event)

      expect(event.preventDefault).toHaveBeenCalled()
      expect((component as any).navigateResults).toHaveBeenCalledWith('up')
    })

    it('should handle Enter key to select current result', () => {
      spyOn(component as any, 'selectCurrentResult')
      const event = new KeyboardEvent('keydown', { key: 'Enter' })
      spyOn(event, 'preventDefault')
      component.onKeyDown(event)

      expect(event.preventDefault).toHaveBeenCalled()
      expect((component as any).selectCurrentResult).toHaveBeenCalled()
    })

    it('should handle Escape key to clear search', () => {
      component.searchInputRef = {
        nativeElement: { focus: jasmine.createSpy('focus') },
      } as any
      const event = new KeyboardEvent('keydown', { key: 'Escape' })
      spyOn(event, 'preventDefault')
      spyOn(component.searchInput, 'reset')

      // Call the onKeyDown method directly
      component.onKeyDown(event)

      expect(event.preventDefault).toHaveBeenCalled()
      expect(component.searchInput.reset).toHaveBeenCalled()
      expect(component.searchInputRef.nativeElement.focus).toHaveBeenCalled()
    })

    it('should not handle navigation/selection keys (except Escape) when there are no results', () => {
      // Ensure search input might have a value, but results are empty
      component.searchInput.setValue('querythatyieldsnoresults')
      component['latestResults'] = {
        actions: [],
        tabs: [],
        bookmarks: [],
        history: [],
      } // Force no results
      fixture.detectChanges()

      // Spy on navigation methods
      spyOn(component as any, 'navigateResults')
      spyOn(component as any, 'selectCurrentResult')

      const event = new KeyboardEvent('keydown', { key: 'ArrowDown' })
      spyOn(event, 'preventDefault')
      component.onKeyDown(event)

      // ArrowDown should not be prevented, and navigation should not occur if no results
      expect(event.preventDefault).not.toHaveBeenCalled()
      expect((component as any).navigateResults).not.toHaveBeenCalled()
      expect((component as any).selectCurrentResult).not.toHaveBeenCalled() // Also check select
    })

    it('should correctly navigate down through results', () => {
      // latestResults is set in beforeEach to have 5 items.
      // actions: 2, tabs: 1, bookmarks: 1, history: 1
      // Indices: 0, 1 (actions), 2 (tabs), 3 (bookmarks), 4 (history)

      component.selectedIndex = 0
      ;(component as any).navigateResults('down')
      expect(component.selectedIndex).toBe(1) // Moves from Action 1 to Action 2

      component.selectedIndex = 1
      ;(component as any).navigateResults('down')
      expect(component.selectedIndex).toBe(2) // Moves from Action 2 to Tab 1

      component.selectedIndex = 4 // Last item (index 4)
      ;(component as any).navigateResults('down')
      expect(component.selectedIndex).toBe(0) // Wraps to first item
    })

    it('should wrap around when navigating down from last result', () => {
      // latestResults is set in beforeEach to have 5 items.
      // Indices: 0, 1 (actions), 2 (tabs), 3 (bookmarks), 4 (history)
      component.selectedIndex = 4 // Last result (index 4 out of 0-4)
      ;(component as any).navigateResults('down')
      expect(component.selectedIndex).toBe(0) // Should wrap to first
    })

    it('should correctly navigate up through results', () => {
      // latestResults is set in beforeEach to have 5 items.
      component.selectedIndex = 1
      ;(component as any).navigateResults('up')
      expect(component.selectedIndex).toBe(0)
    })

    it('should wrap around when navigating up from first result', () => {
      // latestResults is set in beforeEach to have 5 items.
      component.selectedIndex = 0
      ;(component as any).navigateResults('up')
      expect(component.selectedIndex).toBe(4) // Should wrap to last (index 4 for 5 items)
    })
  })

  describe('Browser action search', () => {
    /** Names the actions stream yields once the search input reads `query`. */
    async function searchActionNames(query: string): Promise<string[]> {
      let latest: BrowserAction[] = []
      const subscription = component['_initializeActionsStream']().subscribe(
        (actions: BrowserAction[]) => (latest = actions),
      )
      component.searchInput.setValue(query)
      await new Promise((resolve) => setTimeout(resolve))
      subscription.unsubscribe()
      return latest.map((action) => action.name)
    }

    it('ranks the "Move current tab" actions first for "move tab"', async () => {
      const names = await searchActionNames('move tab')

      expect(names.slice(0, 2)).toEqual([
        'Move current tab to position…',
        'Move current tab to another window',
      ])
    })

    it('keeps every result plain fuzzy search found', async () => {
      const actions = await mockBrowserActionsService.getBrowserActions()
      for (const query of ['move tab', 'mvoe tab', 'clsoe tabs', 'tab']) {
        const fuzzyNames = createFuseInstance<BrowserAction>(actions, [
          'name',
          'keywords',
        ])
          .search(query)
          .map((result) => result.item.name)

        const names = await searchActionNames(query)

        expect([...names].sort())
          .withContext(query)
          .toEqual([...fuzzyNames].sort())
      }
    })

    it('still tolerates typos', async () => {
      expect(await searchActionNames('clsoe tabs to the rigth')).toContain(
        'Close tabs to the right',
      )
    })
  })

  describe('Result group order', () => {
    const teslaTab = createMockTab({
      id: 7,
      title: 'Design Your Cybertruck | Tesla',
      url: 'https://www.tesla.com/cybertruck/design#overview',
    })

    /**
     * Types `query` and waits until the actions and tabs streams have both
     * answered it (or a few ticks pass), then renders.
     */
    async function search(query: string): Promise<void> {
      // The result streams subscribe to the input once the options load.
      await fixture.whenStable()
      await new Promise((resolve) => setTimeout(resolve))
      component.searchInput.setValue(query)
      fixture.changeDetectorRef.markForCheck()
      fixture.detectChanges()
      for (let tick = 0; tick < 50; tick++) {
        const results = component['latestResults']
        if (results && 0 < results.actions.length && 0 < results.tabs.length) {
          break
        }
        await new Promise((resolve) => setTimeout(resolve))
      }
      fixture.changeDetectorRef.markForCheck()
      fixture.detectChanges()
    }

    function renderedGroupLabels(): string[] {
      return Array.from(
        fixture.nativeElement.querySelectorAll('.result-group'),
        (group: Element) => group.getAttribute('aria-label') ?? '',
      )
    }

    beforeEach(() => {
      mockChromeService.tabsQuery.and.returnValue(Promise.resolve([teslaTab]))
    })

    it('puts the Tesla tab above a weak action match for "tesla"', async () => {
      await search('tesla')

      const results = component['latestResults']!
      // The fuzzy action match stays listed, just below the closer tab.
      expect(results.actions.map((action) => action.name)).toEqual([
        'Close duplicate tabs',
      ])
      expect(renderedGroupLabels()).toEqual(['Open tabs', 'Actions'])
      expect(component.selectedIndex).toBe(0)
      expect(component.getActiveDescendantId(results)).toBe('tab-0')
    })

    it('opens the Tesla tab, not the action, on Enter', async () => {
      await search('tesla')
      const onClickItem = spyOn(component, 'onClickItem')

      component.onKeyDown(new KeyboardEvent('keydown', { key: 'Enter' }))

      expect(onClickItem).toHaveBeenCalledOnceWith(
        jasmine.objectContaining({ tab: teslaTab }),
      )
    })

    it('keeps actions on top when they match best', async () => {
      await search('dup')

      expect(renderedGroupLabels()[0]).toBe('Actions')
      expect(component.getActiveDescendantId(component['latestResults']!)).toBe(
        'action-0',
      )
    })

    it('numbers rows across groups in display order', async () => {
      await search('tesla')
      const results = component['latestResults']!

      expect(component.getResultIndex('tabs', 0, results)).toBe(0)
      expect(component.getResultIndex('actions', 0, results)).toBe(1)
    })
  })

  describe('Browser Actions', () => {
    it('should demonstrate the bug in "Close tabs to the right" action', async () => {
      // Setup mock for getCurrentTab (the buggy method that returns undefined for popup)
      mockChromeService.getCurrentTab.and.returnValue(
        Promise.resolve(undefined),
      )

      // Setup mock tabs in the current window (unpinned only as per the query)
      const mockTabs: chrome.tabs.Tab[] = [
        {
          id: 1,
          index: 0,
          groupId: -1,
          pinned: false,
          highlighted: false,
          windowId: 1,
          active: false,
          incognito: false,
          selected: false,
          discarded: false,
          autoDiscardable: true,
          frozen: false,
          lastAccessed: 0,
          url: 'https://tab1.com',
          title: 'Tab 1',
        },
        {
          id: 2,
          index: 1,
          groupId: -1,
          pinned: false,
          highlighted: false,
          windowId: 1,
          active: true,
          incognito: false,
          selected: false,
          discarded: false,
          autoDiscardable: true,
          frozen: false,
          lastAccessed: 0,
          url: 'https://active-tab.com',
          title: 'Active Tab',
        },
        {
          id: 3,
          index: 2,
          groupId: -1,
          pinned: false,
          highlighted: false,
          windowId: 1,
          active: false,
          incognito: false,
          selected: false,
          discarded: false,
          autoDiscardable: true,
          frozen: false,
          lastAccessed: 0,
          url: 'https://tab3.com',
          title: 'Tab 3',
        },
      ]

      mockChromeService.tabsQuery.and.returnValue(Promise.resolve(mockTabs))
      mockChromeService.tabsRemove.and.returnValue(Promise.resolve())

      await component.ngOnInit()

      // Test the current buggy implementation (using getCurrentTab)
      const closeTabsActionBuggy = {
        name: 'Close tabs to the right',
        action: async () => {
          const currentTab = await mockChromeService.getCurrentTab()
          const tabs = await mockChromeService.tabsQuery({
            currentWindow: true,
            pinned: false,
          })

          const findIndex = tabs.findIndex((t) => t.id === currentTab?.id)
          if (findIndex === -1) {
            return
          }

          const tabIds = tabs.slice(findIndex + 1).map((t) => t.id)
          if (0 < tabIds.length) {
            await mockChromeService.tabsRemove(tabIds)
          }
        },
      }

      await component.onClickItem(closeTabsActionBuggy)

      expect(mockChromeService.getCurrentTab).toHaveBeenCalled()
      expect(mockChromeService.tabsQuery).toHaveBeenCalledWith({
        currentWindow: true,
        pinned: false,
      })
      // Should NOT remove any tabs because getCurrentTab returns undefined
      expect(mockChromeService.tabsRemove).not.toHaveBeenCalled()
    })

    it('should execute "Close tabs to the right" action correctly with the fix', async () => {
      // Setup mock for getCurrentActiveTab (the correct method)
      const activeTab: chrome.tabs.Tab = {
        id: 2,
        index: 1,
        groupId: -1,
        pinned: false,
        highlighted: false,
        windowId: 1,
        active: true,
        incognito: false,
        selected: false,
        discarded: false,
        autoDiscardable: true,
        frozen: false,
        lastAccessed: 0,
        url: 'https://active-tab.com',
        title: 'Active Tab',
      }

      // Setup mock tabs in the current window (unpinned only as per the query)
      const mockTabs: chrome.tabs.Tab[] = [
        {
          id: 1,
          index: 0,
          groupId: -1,
          pinned: false,
          highlighted: false,
          windowId: 1,
          active: false,
          incognito: false,
          selected: false,
          discarded: false,
          autoDiscardable: true,
          frozen: false,
          lastAccessed: 0,
          url: 'https://tab1.com',
          title: 'Tab 1',
        },
        activeTab,
        {
          id: 3,
          index: 2,
          groupId: -1,
          pinned: false,
          highlighted: false,
          windowId: 1,
          active: false,
          incognito: false,
          selected: false,
          discarded: false,
          autoDiscardable: true,
          frozen: false,
          lastAccessed: 0,
          url: 'https://tab3.com',
          title: 'Tab 3',
        },
        {
          id: 4,
          index: 3,
          groupId: -1,
          pinned: false,
          highlighted: false,
          windowId: 1,
          active: false,
          incognito: false,
          selected: false,
          discarded: false,
          autoDiscardable: true,
          frozen: false,
          lastAccessed: 0,
          url: 'https://tab4.com',
          title: 'Tab 4',
        },
      ]

      mockChromeService.getCurrentActiveTab.and.returnValue(
        Promise.resolve(activeTab),
      )
      mockChromeService.tabsQuery.and.returnValue(Promise.resolve(mockTabs))
      mockChromeService.tabsRemove.and.returnValue(Promise.resolve())

      await component.ngOnInit()

      // Test the fixed implementation (using getCurrentActiveTab)
      const closeTabsActionFixed = {
        name: 'Close tabs to the right',
        action: async () => {
          const currentTab = await mockChromeService.getCurrentActiveTab()
          const tabs = await mockChromeService.tabsQuery({
            currentWindow: true,
            pinned: false,
          })

          const findIndex = tabs.findIndex((t) => t.id === currentTab.id)
          if (findIndex === -1) {
            return
          }

          const tabIds = tabs.slice(findIndex + 1).map((t) => t.id)
          if (0 < tabIds.length) {
            await mockChromeService.tabsRemove(tabIds)
          }
        },
      }

      await component.onClickItem(closeTabsActionFixed)

      expect(mockChromeService.getCurrentActiveTab).toHaveBeenCalled()
      expect(mockChromeService.tabsQuery).toHaveBeenCalledWith({
        currentWindow: true,
        pinned: false,
      })
      // Should remove tabs 3 and 4 (to the right of active tab 2)
      expect(mockChromeService.tabsRemove).toHaveBeenCalledWith([3, 4])
    })

    it('should execute Copy URL action correctly', async () => {
      // Setup mock for getCurrentActiveTab with proper Tab interface
      const mockTab: chrome.tabs.Tab = {
        id: 1,
        index: 0,
        groupId: -1,
        pinned: false,
        highlighted: false,
        windowId: 1,
        active: true,
        incognito: false,
        selected: false,
        discarded: false,
        autoDiscardable: true,
        frozen: false,
        lastAccessed: 0,
        url: 'https://example.com',
        title: 'Example',
      }
      mockChromeService.getHighlightedTabs.and.returnValue(
        Promise.resolve([mockTab]),
      )
      mockChromeService.copyToClipboard.and.returnValue(Promise.resolve())

      await component.ngOnInit()

      // Use the actual browser action from the service
      const browserActions = await mockBrowserActionsService.getBrowserActions()
      const copyUrlAction = browserActions.find(
        (action) => action.name === 'Copy URL',
      )

      expect(copyUrlAction).toBeDefined()
      await component.onClickItem(copyUrlAction!)

      expect(mockChromeService.getHighlightedTabs).toHaveBeenCalled()
      expect(mockChromeService.copyToClipboard).toHaveBeenCalledWith(
        'https://example.com',
      )
    })

    it('should handle Copy URL action when tab has no URL', async () => {
      // Setup mock for getHighlightedTabs with no URL
      const mockTab: chrome.tabs.Tab = {
        id: 1,
        index: 0,
        groupId: -1,
        pinned: false,
        highlighted: false,
        windowId: 1,
        active: true,
        incognito: false,
        selected: false,
        discarded: false,
        autoDiscardable: true,
        frozen: false,
        lastAccessed: 0,
        url: undefined,
        title: 'Example',
      }
      mockChromeService.getHighlightedTabs.and.returnValue(
        Promise.resolve([mockTab]),
      )
      mockChromeService.copyToClipboard.and.returnValue(Promise.resolve())

      await component.ngOnInit()

      // Use the actual browser action from the service
      const browserActions = await mockBrowserActionsService.getBrowserActions()
      const copyUrlAction = browserActions.find(
        (action) => action.name === 'Copy URL',
      )

      expect(copyUrlAction).toBeDefined()
      await component.onClickItem(copyUrlAction!)

      expect(mockChromeService.getHighlightedTabs).toHaveBeenCalled()
      expect(mockChromeService.copyToClipboard).not.toHaveBeenCalled()
    })

    it('should use browser actions service for actions', () => {
      // This test just verifies that the component depends on and uses the browser actions service
      expect(component['browserActionsService']).toBeDefined()
      expect(component['browserActionsService']).toBe(mockBrowserActionsService)
    })

    it('should execute browser actions through onClickItem', async () => {
      const mockAction = {
        name: 'Test Action',
        action: jasmine
          .createSpy('testAction')
          .and.returnValue(Promise.resolve()),
      }

      await component.onClickItem(mockAction)

      expect(mockAction.action).toHaveBeenCalled()
    })
  })

  describe('Move tabs to another window', () => {
    const makeWindow = (over: any = {}): chrome.windows.Window =>
      ({
        id: 2,
        type: 'normal',
        incognito: false,
        focused: false,
        alwaysOnTop: false,
        tabs: [],
        ...over,
      }) as chrome.windows.Window

    const sourceTab = () =>
      createMockTab({ id: 7, windowId: 1, title: 'Source tab' })

    const sourceWindowWithTwoTabs = () =>
      makeWindow({
        id: 1,
        tabs: [
          createMockTab({ id: 7, windowId: 1 }),
          createMockTab({ id: 8, windowId: 1 }),
        ],
      })

    const otherWindow = () =>
      makeWindow({
        id: 2,
        tabs: [
          createMockTab({
            id: 20,
            windowId: 2,
            active: true,
            title: 'GitHub',
            url: 'https://github.com',
          }),
          createMockTab({
            id: 21,
            windowId: 2,
            title: 'Jira board',
            url: 'https://jira.example.com',
          }),
        ],
      })

    /** Puts the component into move mode with the given destination windows. */
    async function enterMoveMode(
      windows: chrome.windows.Window[],
      tabs = [sourceTab()],
    ): Promise<void> {
      mockChromeService.getHighlightedTabs.and.returnValue(
        Promise.resolve(tabs),
      )
      mockChromeService.getAllWindowsWithTabs.and.returnValue(
        Promise.resolve(windows),
      )
      await component.enterMoveMode()
      await fixture.whenStable()
    }

    beforeEach(() => {
      spyOn(window, 'close')
    })

    describe('entering and leaving', () => {
      it('should open the sub-panel when the panel action is selected', async () => {
        mockChromeService.getHighlightedTabs.and.returnValue(
          Promise.resolve([sourceTab()]),
        )
        mockChromeService.getAllWindowsWithTabs.and.returnValue(
          Promise.resolve([sourceWindowWithTwoTabs(), otherWindow()]),
        )
        const actions = await mockBrowserActionsService.getBrowserActions()
        const panelAction = actions.find(
          (action) => action.panel === 'move-tabs-to-window',
        )
        expect(panelAction).toBeDefined()

        await component.onClickItem(panelAction)

        expect(component.isMoveMode).toBe(true)
        expect(window.close).not.toHaveBeenCalled()
      })

      it('should not enter move mode without any highlighted tab', async () => {
        await enterMoveMode([otherWindow()], [])

        expect(component.isMoveMode).toBe(false)
      })

      it('should bind the search box to the sub-panel control', async () => {
        expect(component.activeSearchControl).toBe(component.searchInput)

        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        expect(component.activeSearchControl).toBe(component.moveSearchInput)
      })

      it('should keep the previous query and selection when leaving', async () => {
        component.searchInput.setValue('test')
        spyOn(component.searchInput, 'reset')
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])
        // Set the cursor once the sub-panel is up: the point of the test is
        // that leaving it does not disturb the search state behind it.
        component.selectedIndex = 3

        component.onKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }))

        expect(component.isMoveMode).toBe(false)
        expect(component.searchInput.value).toBe('test')
        expect(component.selectedIndex).toBe(3)
        expect(component.searchInput.reset).not.toHaveBeenCalled()
        expect(window.close).not.toHaveBeenCalled()
      })

      it('should clear the sub-panel query so a later visit is unfiltered', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])
        component.moveSearchInput.setValue('jira')
        await fixture.whenStable()

        component.exitMoveMode()
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        expect(component.moveSearchInput.value).toBe('')
        expect(component.moveTargets.length).toBe(2)
      })
    })

    describe('destination list', () => {
      it('should list New window first, then eligible windows', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        expect(component.moveTargets.map((t) => t.label)).toEqual([
          'New window',
          'GitHub',
        ])
      })

      it('should exclude the source window', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        expect(
          component.moveTargets.some((target) => target.windowId === 1),
        ).toBe(false)
      })

      it('should exclude windows from the other incognito profile', async () => {
        await enterMoveMode([
          sourceWindowWithTwoTabs(),
          makeWindow({ id: 3, incognito: true, tabs: [createMockTab()] }),
        ])

        expect(component.moveTargets.map((t) => t.windowId)).toEqual([null])
      })

      it('should hide New window when the whole source window is moving', async () => {
        const tabs = [
          createMockTab({ id: 7, windowId: 1 }),
          createMockTab({ id: 8, windowId: 1 }),
        ]
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()], tabs)

        expect(component.moveTargets.map((t) => t.label)).toEqual(['GitHub'])
      })

      it('should summarise a window by its tab count and other titles', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        const target = component.moveTargets.find((t) => t.windowId === 2)
        expect(target.subtitle).toBe('2 tabs \u00b7 Jira board')
      })

      it('should match a window by a non-active tab title', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        component.moveSearchInput.setValue('jira')
        await fixture.whenStable()

        expect(component.moveTargets.map((t) => t.windowId)).toEqual([2])
      })

      it('should keep New window for a matching query and drop it otherwise', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        component.moveSearchInput.setValue('new')
        await fixture.whenStable()
        expect(component.moveTargets[0].kind).toBe('new-window')

        component.moveSearchInput.setValue('jira')
        await fixture.whenStable()
        expect(component.moveTargets.some((t) => t.kind === 'new-window')).toBe(
          false,
        )
      })
    })

    describe('keyboard navigation', () => {
      it('should wrap without disturbing the search selection', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])
        component.selectedIndex = 3

        component.onKeyDown(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
        expect(component.moveSelectedIndex).toBe(1)

        component.onKeyDown(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
        expect(component.moveSelectedIndex).toBe(0)

        component.onKeyDown(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
        expect(component.moveSelectedIndex).toBe(1)

        expect(component.selectedIndex).toBe(3)
      })

      it('should navigate with Tab and Shift+Tab', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        component.onKeyDown(new KeyboardEvent('keydown', { key: 'Tab' }))
        expect(component.moveSelectedIndex).toBe(1)

        component.onKeyDown(
          new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true }),
        )
        expect(component.moveSelectedIndex).toBe(0)
      })

      it('should reset the cursor when the query changes', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])
        component.moveSelectedIndex = 1

        component.moveSearchInput.setValue('git')
        await fixture.whenStable()

        expect(component.moveSelectedIndex).toBe(0)
      })

      it('should expose the active descendant id', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])
        component.moveSelectedIndex = 1

        expect(component.getMoveActiveDescendantId(component.moveTargets)).toBe(
          'move-target-1',
        )
        expect(component.getMoveActiveDescendantId([])).toBeNull()
      })
    })

    describe('committing the move', () => {
      it('should pop the tabs out into a new window', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        component.onKeyDown(new KeyboardEvent('keydown', { key: 'Enter' }))
        await fixture.whenStable()

        expect(mockChromeService.moveTabsToNewWindow).toHaveBeenCalledWith(
          [jasmine.objectContaining({ id: 7 })],
          true,
        )
        expect(window.close).toHaveBeenCalled()
      })

      it('should activate the tab before focusing its new window', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])
        const calls: string[] = []
        mockChromeService.moveTabsToWindow.and.callFake(async () => {
          calls.push('move')
        })
        mockChromeService.activateTab.and.callFake((async () => {
          calls.push('activateTab')
        }) as any)
        mockChromeService.activateWindow.and.callFake((async () => {
          calls.push('activateWindow')
        }) as any)

        await component.commitMove(
          component.moveTargets.find((t) => t.windowId === 2),
        )

        // Focusing another window tears down the popup, so it has to be last.
        expect(calls).toEqual(['move', 'activateTab', 'activateWindow'])
        expect(window.close).toHaveBeenCalled()
      })

      it('should skip the follow-up when asked not to follow', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])

        await component.commitMove(
          component.moveTargets.find((t) => t.windowId === 2),
          false,
        )

        expect(mockChromeService.activateTab).not.toHaveBeenCalled()
        expect(mockChromeService.activateWindow).not.toHaveBeenCalled()
        expect(window.close).toHaveBeenCalled()
      })

      it('should stay open and report when the move fails', async () => {
        spyOn(console, 'error')
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])
        mockChromeService.moveTabsToWindow.and.returnValue(
          Promise.reject(new Error('boom')),
        )

        await component.commitMove(
          component.moveTargets.find((t) => t.windowId === 2),
        )

        expect(window.close).not.toHaveBeenCalled()
        expect(component.isMoveMode).toBe(true)
        expect(component.moveError).toBeTruthy()
      })

      it('should commit from a click', async () => {
        await enterMoveMode([sourceWindowWithTwoTabs(), otherWindow()])
        const target = component.moveTargets.find((t) => t.windowId === 2)

        component.handleMoveTargetClick(target, 1)
        await fixture.whenStable()

        expect(component.moveSelectedIndex).toBe(1)
        expect(mockChromeService.moveTabsToWindow).toHaveBeenCalledWith(
          [jasmine.objectContaining({ id: 7 })],
          2,
        )
      })

      it('should do nothing on Enter with no destinations', async () => {
        await enterMoveMode([makeWindow({ id: 1, tabs: [sourceTab()] })])

        expect(component.moveTargets.length).toBe(0)
        component.onKeyDown(new KeyboardEvent('keydown', { key: 'Enter' }))
        await fixture.whenStable()

        expect(mockChromeService.moveTabsToNewWindow).not.toHaveBeenCalled()
        expect(window.close).not.toHaveBeenCalled()
      })
    })
  })

  describe('Move tabs to position', () => {
    /** A window of `count` tabs with ids 1..count, the first `pinned` pinned. */
    const makeWindowTabs = (count: number, pinned = 0) =>
      Array.from({ length: count }, (_, i) =>
        createMockTab({
          id: i + 1,
          index: i,
          windowId: 1,
          pinned: i < pinned,
          title: `Tab ${i + 1}`,
        }),
      )

    /** Enters the position panel for `selected` (tab ids) in `windowTabs`. */
    async function enterPositionMode(
      windowTabs: chrome.tabs.Tab[],
      selected: number[],
    ): Promise<void> {
      mockChromeService.getHighlightedTabs.and.returnValue(
        Promise.resolve(windowTabs.filter((tab) => selected.includes(tab.id))),
      )
      mockChromeService.tabsQuery.and.returnValue(Promise.resolve(windowTabs))
      await component.enterPositionMode()
      await fixture.whenStable()
    }

    const press = (key: string, init: KeyboardEventInit = {}) =>
      component.onKeyDown(new KeyboardEvent('keydown', { key, ...init }))

    beforeEach(() => {
      spyOn(window, 'close')
    })

    describe('entering and leaving', () => {
      it('should open the panel when the panel action is selected', async () => {
        const windowTabs = makeWindowTabs(3)
        mockChromeService.getHighlightedTabs.and.returnValue(
          Promise.resolve([windowTabs[0]]),
        )
        mockChromeService.tabsQuery.and.returnValue(Promise.resolve(windowTabs))
        const actions = await mockBrowserActionsService.getBrowserActions()
        const panelAction = actions.find(
          (action) => action.panel === 'move-tabs-to-position',
        )
        expect(panelAction).toBeDefined()

        await component.onClickItem(panelAction)

        expect(component.isPositionMode).toBe(true)
        expect(window.close).not.toHaveBeenCalled()
      })

      it('should not enter without any highlighted tab', async () => {
        await enterPositionMode(makeWindowTabs(3), [])

        expect(component.isPositionMode).toBe(false)
      })

      it('should go back to search on Escape, keeping the query', async () => {
        component.searchInput.setValue('pos')
        await enterPositionMode(makeWindowTabs(3), [1])

        press('Escape')

        expect(component.isPositionMode).toBe(false)
        expect(component.activeSearchControl).toBe(component.searchInput)
        expect(component.searchInput.value).toBe('pos')
        expect(window.close).not.toHaveBeenCalled()
      })

      it('should bind the search box to an empty control', async () => {
        component.searchInput.setValue('pos')
        await enterPositionMode(makeWindowTabs(3), [1])

        expect(component.activeSearchControl).toBe(
          component.positionSearchInput,
        )
        expect(component.positionSearchInput.value).toBe('')
      })
    })

    describe('rows', () => {
      it('should offer #1..#8 and #9 (last) in a large window', async () => {
        await enterPositionMode(makeWindowTabs(12), [5])

        expect(component.positionTargets.map((t) => t.position)).toEqual([
          1, 2, 3, 4, 5, 6, 7, 8, 9,
        ])
        // #9 shows the last tab, not the ninth.
        expect(component.positionTargets[8].tabTitle).toBe('Tab 12')
      })

      it('should only offer slots that exist, plus last', async () => {
        await enterPositionMode(makeWindowTabs(5), [2])

        expect(component.positionTargets.map((t) => t.position)).toEqual([
          1, 2, 3, 4, 9,
        ])
      })

      it('should show the tab in each slot and mark the moving one', async () => {
        await enterPositionMode(makeWindowTabs(5), [2])

        const second = component.positionTargets[1]
        expect(second.tabTitle).toBe('Tab 2')
        expect(second.isMovingTab).toBe(true)
        expect(component.positionTargets[0].isMovingTab).toBe(false)
      })

      it('should flag the slots that pin or unpin the moved tab', async () => {
        // Tabs 1-2 pinned; moving unpinned tab 4.
        await enterPositionMode(makeWindowTabs(5, 2), [4])

        expect(component.positionTargets.map((t) => t.pinChange)).toEqual([
          'pin',
          'pin',
          null,
          null,
          null,
        ])
      })

      it('should flag unpinning a pinned tab moved past the pinned block', async () => {
        await enterPositionMode(makeWindowTabs(5, 2), [1])

        expect(component.positionTargets.map((t) => t.pinChange)).toEqual([
          null,
          null,
          'unpin',
          'unpin',
          'unpin',
        ])
      })

      it('should expose the active descendant id', async () => {
        await enterPositionMode(makeWindowTabs(5), [2])
        press('ArrowDown')

        expect(component.getPositionActiveDescendantId()).toBe(
          'position-target-1',
        )
      })

      it('should wrap around with the arrow keys', async () => {
        await enterPositionMode(makeWindowTabs(3), [1])

        press('ArrowUp')

        expect(component.positionSelectedIndex).toBe(
          component.positionTargets.length - 1,
        )
      })
    })

    describe('committing', () => {
      it('should move to the slot of the pressed digit', async () => {
        await enterPositionMode(makeWindowTabs(12), [5])

        press('3')
        await fixture.whenStable()

        expect(mockChromeService.moveTabsToPosition).toHaveBeenCalledWith(
          [jasmine.objectContaining({ id: 5 })],
          3,
        )
        expect(window.close).toHaveBeenCalled()
      })

      it('should treat 9 as the last tab even in a small window', async () => {
        await enterPositionMode(makeWindowTabs(3), [1])

        press('9')
        await fixture.whenStable()

        expect(mockChromeService.moveTabsToPosition).toHaveBeenCalledWith(
          [jasmine.objectContaining({ id: 1 })],
          9,
        )
      })

      it('should ignore a digit with no matching slot', async () => {
        await enterPositionMode(makeWindowTabs(3), [1])

        press('5')
        await fixture.whenStable()

        expect(mockChromeService.moveTabsToPosition).not.toHaveBeenCalled()
        expect(component.isPositionMode).toBe(true)
      })

      it('should leave modified digits to the browser', async () => {
        await enterPositionMode(makeWindowTabs(5), [1])

        press('2', { ctrlKey: true })
        await fixture.whenStable()

        expect(mockChromeService.moveTabsToPosition).not.toHaveBeenCalled()
      })

      it('should move every selected tab as one block', async () => {
        await enterPositionMode(makeWindowTabs(6), [4, 5])

        press('Enter')
        await fixture.whenStable()

        expect(mockChromeService.moveTabsToPosition).toHaveBeenCalledWith(
          [
            jasmine.objectContaining({ id: 4 }),
            jasmine.objectContaining({ id: 5 }),
          ],
          1,
        )
      })

      it('should commit from a click', async () => {
        await enterPositionMode(makeWindowTabs(5), [1])
        const target = component.positionTargets[2]

        component.handlePositionTargetClick(target, 2)
        await fixture.whenStable()

        expect(component.positionSelectedIndex).toBe(2)
        expect(mockChromeService.moveTabsToPosition).toHaveBeenCalledWith(
          [jasmine.objectContaining({ id: 1 })],
          3,
        )
      })

      it('should stay open and report when the move fails', async () => {
        spyOn(console, 'error')
        await enterPositionMode(makeWindowTabs(5), [1])
        mockChromeService.moveTabsToPosition.and.returnValue(
          Promise.reject(new Error('boom')),
        )

        press('2')
        await fixture.whenStable()

        expect(window.close).not.toHaveBeenCalled()
        expect(component.isPositionMode).toBe(true)
        expect(component.positionError).toBeTruthy()
      })
    })
  })
})
