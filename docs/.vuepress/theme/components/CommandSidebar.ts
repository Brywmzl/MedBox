import { Fragment, computed, defineComponent, h, nextTick, onBeforeUnmount, onMounted, ref, resolveComponent, watch } from "vue";
import { usePageData, usePageFrontmatter, useRouteLocale, withBase } from "@vuepress/client";
import commandIndex from "../../command-index.json";

type CommandItem = {
  title: string;
  label?: string;
  tags?: string[];
  link: string;
  icon: string;
};

type NormalizedCommandItem = {
  title: string;
  label: string;
  tags: string[];
  link: string;
  icon: string;
  normalizedTags: string[];
  normalizedSearchText: string;
};

const normalizeText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const normalizeKey = (value: unknown): string => normalizeText(value).toLowerCase();

const normalizeTags = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];

  return Array.from(new Set(value.map((item) => normalizeText(item)).filter(Boolean)));
};

const PREFERRED_COMMAND_TAGS = [
  "点",
  "曲线",
  "曲面",
  "标注",
  "选择",
  "变换",
  "物件",
  "图层",
  "文字",
  "分组",
  "工具",
  "统计",
  "分析",
];

const sortByLabel = (left: string, right: string): number =>
  left.localeCompare(right, "zh-Hans-CN", { numeric: true, sensitivity: "base" });

const commandItems = (commandIndex as CommandItem[])
  .map<NormalizedCommandItem>((item) => {
    const title = normalizeText(item.title);
    const label = normalizeText(item.label || item.title);
    const link = normalizeText(item.link);
    const icon = normalizeText(item.icon);
    const tags = normalizeTags(item.tags);

    return {
      title,
      label,
      tags,
      link,
      icon,
      normalizedTags: tags.map((tag) => normalizeKey(tag)),
      normalizedSearchText: `${label} ${title} ${tags.join(" ")}`.toLowerCase(),
    };
  })
  .filter((item) => Boolean(item.title) && Boolean(item.link))
  .sort((left, right) => sortByLabel(left.title, right.title));

const commandPagePaths = new Set(
  commandItems.flatMap((item) => [item.link, `${item.link}.html`, `${item.link}/`])
);

const COMMAND_SIDEBAR_CLASS = "has-command-sidebar";
const COMMAND_DRAWER_OPEN_CLASS = "is-command-drawer-open";
const COMMAND_SIDEBAR_RESIZING_CLASS = "is-resizing-command-sidebar";
const COMMAND_SIDEBAR_STATE_KEY = "medbox-command-sidebar-state";
const COMMAND_SIDEBAR_PANEL_ID = "medbox-command-sidebar";
const COMMAND_SIDEBAR_HEADING_ID = "medbox-command-sidebar-heading";
const COMMAND_SIDEBAR_MOBILE_QUERY = "(max-width: 959px)";
const COMMAND_SIDEBAR_MIN_WIDTH = 280;
const COMMAND_SIDEBAR_MAX_WIDTH = 640;
const COMMAND_FILTERS = [
  { key: "all", label: "All" },
  ...Array.from(new Set([...PREFERRED_COMMAND_TAGS, ...commandItems.flatMap((item) => item.tags)]))
    .sort((left, right) => {
      const leftIndex = PREFERRED_COMMAND_TAGS.indexOf(left);
      const rightIndex = PREFERRED_COMMAND_TAGS.indexOf(right);

      if (leftIndex !== -1 && rightIndex !== -1) return leftIndex - rightIndex;
      if (leftIndex !== -1) return -1;
      if (rightIndex !== -1) return 1;

      return sortByLabel(left, right);
    })
    .map((tag) => ({ key: tag, label: tag })),
];

const matchFilter = (item: NormalizedCommandItem, filterKey: string): boolean => {
  if (filterKey === "all") return true;

  return item.normalizedTags.includes(normalizeKey(filterKey));
};

const sharedKeyword = ref("");
const sharedActiveFilter = ref("all");
export { sharedActiveFilter };
const sharedSidebarWidth = ref<number | null>(null);
let hasRestoredSidebarState = false;

const resolveSidebarWidthBounds = (): { min: number; max: number } => {
  if (typeof window === "undefined") {
    return {
      min: COMMAND_SIDEBAR_MIN_WIDTH,
      max: COMMAND_SIDEBAR_MAX_WIDTH,
    };
  }

  return {
    min: COMMAND_SIDEBAR_MIN_WIDTH,
    max: Math.max(
      COMMAND_SIDEBAR_MIN_WIDTH,
      Math.min(COMMAND_SIDEBAR_MAX_WIDTH, Math.floor(window.innerWidth * 0.45))
    ),
  };
};

const clampSidebarWidth = (value: number): number => {
  const { min, max } = resolveSidebarWidthBounds();

  return Math.min(max, Math.max(min, value));
};

const restoreSidebarState = (): void => {
  if (hasRestoredSidebarState || typeof window === "undefined") return;

  hasRestoredSidebarState = true;

  try {
    const rawState = window.sessionStorage.getItem(COMMAND_SIDEBAR_STATE_KEY);

    if (!rawState) return;

    const parsedState = JSON.parse(rawState) as {
      filter?: string;
      keyword?: string;
      width?: number;
    };

    if (typeof parsedState.keyword === "string") sharedKeyword.value = parsedState.keyword;
    if (typeof parsedState.filter === "string" && COMMAND_FILTERS.some((item) => item.key === parsedState.filter)) {
      sharedActiveFilter.value = parsedState.filter;
    }
    if (typeof parsedState.width === "number" && Number.isFinite(parsedState.width)) {
      sharedSidebarWidth.value = clampSidebarWidth(parsedState.width);
    }
  } catch {
    return;
  }
};

const persistSidebarState = (): void => {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(
      COMMAND_SIDEBAR_STATE_KEY,
      JSON.stringify({
        keyword: sharedKeyword.value,
        filter: sharedActiveFilter.value,
        width: sharedSidebarWidth.value,
      })
    );
  } catch {
    return;
  }
};

export default defineComponent({
  name: "CommandSidebar",
  setup() {
    restoreSidebarState();

    const keyword = sharedKeyword;
    const activeFilter = sharedActiveFilter;
    const sidebarWidth = sharedSidebarWidth;
    const pageData = usePageData();
    const frontmatter = usePageFrontmatter();
    const routeLocale = useRouteLocale();
    const RouterLink = resolveComponent("RouterLink");
    const panelElement = ref<HTMLElement | null>(null);
    const searchElement = ref<HTMLInputElement | null>(null);
    const openButtonElement = ref<HTMLButtonElement | null>(null);
    // Match the server markup until handleMobileChange runs on mount.
    const isMobile = ref(false);
    const isDrawerOpen = ref(false);
    const isResizing = ref(false);
    const copiedCommand = ref("");
    const copyStatus = ref("");
    const copyFailed = ref(false);
    let focusBeforeOpen: HTMLElement | null = null;
    let mobileMediaQuery: MediaQueryList | null = null;
    let scrollLockState: {
      bodyOverflow: string;
      bodyPaddingRight: string;
      bodyPosition: string;
      bodyTop: string;
      bodyWidth: string;
      bodyBoxSizing: string;
      rootOverflow: string;
      scrollY: number;
    } | null = null;
    let removeResizeListeners: (() => void) | null = null;
    let copyStatusTimeout: ReturnType<typeof setTimeout> | null = null;
    let copyRequest = 0;
    let isUnmounted = false;

    const enabled = computed(() => {
      const path = pageData.value.path;
      const locale = routeLocale.value || "/";
      const cmdsBasePath = `${locale}guide`;
      const cmdsHomePaths = new Set([
        cmdsBasePath,
        `${cmdsBasePath}/`,
        `${cmdsBasePath}.html`,
        `${cmdsBasePath}/index.html`,
        `${cmdsBasePath}/README.html`,
      ]);

      if (path !== cmdsBasePath && path !== `${cmdsBasePath}.html` && !path.startsWith(`${cmdsBasePath}/`)) return false;
      if (!cmdsHomePaths.has(path) && !commandPagePaths.has(path)) return false;

      return frontmatter.value.home !== true;
    });

    const filteredItems = computed(() => {
      const value = keyword.value.trim().toLowerCase();

      return commandItems.filter((item) => {
        if (!matchFilter(item, activeFilter.value)) return false;
        if (!value) return true;

        return item.normalizedSearchText.includes(value);
      });
    });

    const syncDocumentState = (): void => {
      if (typeof document === "undefined") return;

      document.documentElement.classList.toggle(COMMAND_SIDEBAR_CLASS, enabled.value);
      document.documentElement.classList.toggle(
        COMMAND_DRAWER_OPEN_CLASS,
        enabled.value && isMobile.value && isDrawerOpen.value
      );
    };

    const syncSidebarWidth = (value: number | null): void => {
      if (typeof document === "undefined") return;

      if (value === null) {
        document.documentElement.style.removeProperty("--command-sidebar-width");

        return;
      }

      document.documentElement.style.setProperty("--command-sidebar-width", `${clampSidebarWidth(value)}px`);
    };

    const lockBackgroundScroll = (): void => {
      if (scrollLockState || typeof document === "undefined" || typeof window === "undefined") return;

      const { body, documentElement } = document;
      const scrollbarWidth = Math.max(0, window.innerWidth - documentElement.clientWidth);
      const bodyPaddingRight = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;

      scrollLockState = {
        bodyOverflow: body.style.overflow,
        bodyPaddingRight: body.style.paddingRight,
        bodyPosition: body.style.position,
        bodyTop: body.style.top,
        bodyWidth: body.style.width,
        bodyBoxSizing: body.style.boxSizing,
        rootOverflow: documentElement.style.overflow,
        scrollY: window.scrollY,
      };
      body.style.overflow = "hidden";
      body.style.position = "fixed";
      body.style.top = `-${scrollLockState.scrollY}px`;
      body.style.width = "100%";
      body.style.boxSizing = "border-box";
      documentElement.style.overflow = "hidden";
      if (scrollbarWidth > 0) body.style.paddingRight = `${bodyPaddingRight + scrollbarWidth}px`;
    };

    const unlockBackgroundScroll = (): void => {
      if (!scrollLockState || typeof document === "undefined") return;

      const { body, documentElement } = document;
      const { scrollY } = scrollLockState;
      body.style.overflow = scrollLockState.bodyOverflow;
      body.style.paddingRight = scrollLockState.bodyPaddingRight;
      body.style.position = scrollLockState.bodyPosition;
      body.style.top = scrollLockState.bodyTop;
      body.style.width = scrollLockState.bodyWidth;
      body.style.boxSizing = scrollLockState.bodyBoxSizing;
      documentElement.style.overflow = scrollLockState.rootOverflow;
      scrollLockState = null;
      window.scrollTo(0, scrollY);
    };

    const stopResize = (): void => {
      isResizing.value = false;

      if (typeof document !== "undefined") {
        document.documentElement.classList.remove(COMMAND_SIDEBAR_RESIZING_CLASS);
      }

      removeResizeListeners?.();
      removeResizeListeners = null;
    };

    const setDrawerOpen = (value: boolean, restoreFocus = true): void => {
      if (value && (!enabled.value || !isMobile.value)) return;
      if (isDrawerOpen.value === value) return;

      isDrawerOpen.value = value;

      if (value) {
        focusBeforeOpen = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        lockBackgroundScroll();
        void nextTick(() => {
          if (!isUnmounted && isDrawerOpen.value) searchElement.value?.focus({ preventScroll: true });
        });
        return;
      }

      unlockBackgroundScroll();
      const previousFocus = focusBeforeOpen;
      focusBeforeOpen = null;
      if (!restoreFocus) return;

      void nextTick(() => {
        if (isUnmounted || isDrawerOpen.value) return;

        const focusTarget = previousFocus?.isConnected ? previousFocus : openButtonElement.value;
        focusTarget?.focus({ preventScroll: true });
      });
    };

    const handleResizeStart = (event: PointerEvent): void => {
      const panel = panelElement.value;
      if (!panel || event.button !== 0 || isMobile.value || isResizing.value) return;

      event.preventDefault();
      const { clientX: startX, pointerId } = event;
      const startWidth = panel.getBoundingClientRect().width;
      const previousWidth = sidebarWidth.value;
      isResizing.value = true;
      document.documentElement.classList.add(COMMAND_SIDEBAR_RESIZING_CLASS);

      const handlePointerMove = (moveEvent: PointerEvent): void => {
        if (moveEvent.pointerId !== pointerId) return;
        const delta = moveEvent.clientX - startX;
        sidebarWidth.value = delta === 0 ? previousWidth : clampSidebarWidth(startWidth + delta);
      };

      const handlePointerUp = (endEvent: PointerEvent): void => {
        if (endEvent.pointerId === pointerId) stopResize();
      };

      removeResizeListeners = () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerUp);
        window.removeEventListener("blur", stopResize);
      };

      window.addEventListener("pointermove", handlePointerMove);
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerUp);
      window.addEventListener("blur", stopResize);
    };

    const handleWindowResize = (): void => {
      if (!mobileMediaQuery) handleMobileChange();
      syncSidebarWidth(sidebarWidth.value);
    };

    const handleMobileChange = (): void => {
      isMobile.value = mobileMediaQuery?.matches ?? window.innerWidth <= 959;
      if (isMobile.value) stopResize();
      if (!isMobile.value) setDrawerOpen(false, false);
    };

    const handleDocumentKeydown = (event: KeyboardEvent): void => {
      if (!isMobile.value || !isDrawerOpen.value) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setDrawerOpen(false);
        return;
      }

      if (event.key !== "Tab") return;

      const focusableElements = Array.from(
        panelElement.value?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        ) ?? []
      ).filter((element) => element.getClientRects().length > 0);
      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) {
        event.preventDefault();
        panelElement.value?.focus();
        return;
      }

      const focusOutsidePanel = !panelElement.value?.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === firstElement || focusOutsidePanel)) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && (document.activeElement === lastElement || focusOutsidePanel)) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    const handleCommandClick = (event: MouseEvent): void => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

      const currentPage =
        event.currentTarget instanceof HTMLAnchorElement &&
        event.currentTarget.getAttribute("aria-current") === "page";

      setDrawerOpen(false, currentPage);
    };

    const copyCommand = async (command: string): Promise<void> => {
      const request = ++copyRequest;
      if (copyStatusTimeout !== null) clearTimeout(copyStatusTimeout);
      copiedCommand.value = "";
      copyStatus.value = "";
      copyFailed.value = false;

      try {
        if (typeof navigator === "undefined" || !navigator.clipboard) throw new Error("Clipboard unavailable");

        await navigator.clipboard.writeText(command);
        if (isUnmounted || request !== copyRequest) return;

        copiedCommand.value = command;
        copyFailed.value = false;
        copyStatus.value = `已复制 ${command}`;
      } catch {
        if (isUnmounted || request !== copyRequest) return;

        copyFailed.value = true;
        copyStatus.value = "复制失败，请手动复制命令名称";
      }

      copyStatusTimeout = setTimeout(() => {
        copiedCommand.value = "";
        copyStatus.value = "";
        copyFailed.value = false;
        copyStatusTimeout = null;
      }, 3000);
    };

    watch([enabled, isMobile, isDrawerOpen], syncDocumentState, { immediate: true });
    watch(sidebarWidth, syncSidebarWidth, { immediate: true });
    watch([keyword, activeFilter, sidebarWidth], persistSidebarState, { immediate: true });
    watch(
      enabled,
      (isEnabled) => {
        if (!isEnabled) setDrawerOpen(false, false);
      },
      { flush: "sync" }
    );
    watch(() => pageData.value.path, () => setDrawerOpen(false, false));

    onMounted(() => {
      mobileMediaQuery = typeof window.matchMedia === "function"
        ? window.matchMedia(COMMAND_SIDEBAR_MOBILE_QUERY)
        : null;
      handleMobileChange();
      if (mobileMediaQuery) {
        if (typeof mobileMediaQuery.addEventListener === "function") {
          mobileMediaQuery.addEventListener("change", handleMobileChange);
        } else {
          mobileMediaQuery.addListener(handleMobileChange);
        }
      }
      window.addEventListener("resize", handleWindowResize);
      document.addEventListener("keydown", handleDocumentKeydown);
    });

    onBeforeUnmount(() => {
      isUnmounted = true;
      copyRequest += 1;
      if (copyStatusTimeout !== null) clearTimeout(copyStatusTimeout);
      if (mobileMediaQuery) {
        if (typeof mobileMediaQuery.removeEventListener === "function") {
          mobileMediaQuery.removeEventListener("change", handleMobileChange);
        } else {
          mobileMediaQuery.removeListener(handleMobileChange);
        }
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", handleWindowResize);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("keydown", handleDocumentKeydown);
        document.documentElement.classList.remove(COMMAND_SIDEBAR_CLASS, COMMAND_DRAWER_OPEN_CLASS);
      }
      setDrawerOpen(false, false);
      unlockBackgroundScroll();
      stopResize();
    });

    return () =>
      h(Fragment, [
        enabled.value ? h("div", { class: "command-sidebar-mobile-toolbar" }, [
          h(
            "button",
            {
              ref: openButtonElement,
              type: "button",
              class: "command-sidebar-open-button",
              "aria-controls": COMMAND_SIDEBAR_PANEL_ID,
              "aria-expanded": isDrawerOpen.value ? "true" : "false",
              "aria-haspopup": "dialog",
              onClick: () => setDrawerOpen(true),
            },
            [
              h("svg", {
                class: "command-sidebar-open-icon",
                xmlns: "http://www.w3.org/2000/svg",
                viewBox: "0 0 24 24",
                fill: "none",
                stroke: "currentColor",
                "stroke-width": "2",
                "stroke-linecap": "round",
                "stroke-linejoin": "round",
                "aria-hidden": "true",
              }, [
                h("path", { d: "M4 6h16M4 12h16M4 18h16" }),
              ]),
              h("span", "命令列表"),
            ]
          ),
        ]) : null,
        isMobile.value && enabled.value && isDrawerOpen.value
          ? h("div", {
              class: "command-sidebar-backdrop",
              "aria-hidden": "true",
              onClick: () => setDrawerOpen(false),
            })
          : null,
        h(
          "aside",
          {
            id: COMMAND_SIDEBAR_PANEL_ID,
            ref: panelElement,
            class: [
              "command-sidebar-panel",
              {
                "is-hidden": !enabled.value,
                "is-collapsed": isMobile.value && !isDrawerOpen.value,
                "is-drawer-open": isMobile.value && isDrawerOpen.value,
              },
            ],
            role: isMobile.value ? "dialog" : undefined,
            tabindex: -1,
            "aria-modal": isMobile.value && isDrawerOpen.value ? "true" : undefined,
            "aria-label": isMobile.value ? undefined : "命令列表",
            "aria-labelledby": isMobile.value ? COMMAND_SIDEBAR_HEADING_ID : undefined,
            "aria-hidden": !enabled.value || (isMobile.value && !isDrawerOpen.value) ? "true" : "false",
            inert: !enabled.value || (isMobile.value && !isDrawerOpen.value) ? "" : undefined,
          },
          [
            isMobile.value ? h("div", { class: "command-sidebar-toolbar" }, [
              h("h2", { id: COMMAND_SIDEBAR_HEADING_ID, class: "command-sidebar-heading" }, "命令"),
              h("span", { class: "command-sidebar-count" }, `${filteredItems.value.length} 项`),
              h("button", {
                type: "button",
                class: "command-sidebar-close-button",
                "aria-label": "关闭命令列表",
                onClick: () => setDrawerOpen(false),
              }, "关闭"),
            ]) : null,
            h("div", { class: "command-sidebar-controls" }, [
              h("div", { class: "command-sidebar-search" }, [
                h("span", { class: "command-sidebar-search-icon", "aria-hidden": "true" }),
                h("input", {
                  ref: searchElement,
                  class: "command-sidebar-input",
                  type: "text",
                  value: keyword.value,
                  placeholder: "搜索命令",
                  "aria-label": "搜索命令",
                  autocomplete: "off",
                  spellcheck: "false",
                  onInput: (event: Event) => {
                    keyword.value = (event.target as HTMLInputElement).value;
                  },
                }),
              ]),
              h(
                "div",
                { class: "command-sidebar-filters", role: "group", "aria-label": "命令分类筛选" },
                COMMAND_FILTERS.map((filterItem) =>
                  h(
                    "button",
                    {
                      type: "button",
                      class: ["command-sidebar-filter", { active: activeFilter.value === filterItem.key }],
                      "aria-pressed": activeFilter.value === filterItem.key ? "true" : "false",
                      onClick: () => {
                        activeFilter.value = filterItem.key;
                      },
                    },
                    filterItem.label
                  )
                )
              ),
            ]),
            h(
              "div",
              { class: "command-sidebar-list" },
              filteredItems.value.length > 0
                ? filteredItems.value.map((item) => {
                    const active = pageData.value.path === item.link || pageData.value.path === `${item.link}.html`;

                    return h(
                      "div",
                      {
                        class: ["command-sidebar-item", { active }],
                        key: item.title,
                      },
                      [
                        h(
                          RouterLink,
                          {
                            class: "command-sidebar-item-link",
                            to: item.link.endsWith(".html") || item.link.endsWith("/") ? item.link : `${item.link}.html`,
                            "aria-current": active ? "page" : undefined,
                            onClick: handleCommandClick,
                          },
                          () => [
                            h("img", {
                              class: "command-sidebar-item-icon",
                              src: withBase(item.icon),
                              alt: "",
                              loading: "lazy",
                              decoding: "async",
                            }),
                            h("div", { class: "command-sidebar-item-text-wrapper" }, [
                              h("span", { class: "command-sidebar-item-label" }, item.label),
                              h("span", { class: "command-sidebar-item-title" }, item.title),
                            ]),
                          ]
                        ),
                        h("button", {
                          type: "button",
                          class: ["command-sidebar-item-copy", { "is-copied": copiedCommand.value === item.title }],
                          title: copiedCommand.value === item.title ? "已复制" : "复制命令",
                          "aria-label": copiedCommand.value === item.title ? `已复制 ${item.title}` : `复制命令 ${item.title}`,
                          onClick: () => void copyCommand(item.title),
                        }, [
                          h("svg", {
                            xmlns: "http://www.w3.org/2000/svg",
                            viewBox: "0 0 24 24",
                            fill: "none",
                            stroke: "currentColor",
                            "stroke-width": "2",
                            "stroke-linecap": "round",
                            "stroke-linejoin": "round",
                            class: "command-sidebar-copy-icon",
                            "aria-hidden": "true",
                          }, [
                            h("rect", { x: "9", y: "9", width: "13", height: "13", rx: "2", ry: "2" }),
                            h("path", { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" })
                          ])
                        ])
                      ]
                    );
                  })
                : [
                    h("div", { class: "command-sidebar-empty" }, [
                      h("p", { class: "command-sidebar-empty-title" }, "未找到匹配的命令"),
                      h(
                        "p",
                        { class: "command-sidebar-empty-text" },
                        "试试更换关键词或切换筛选标签"
                      ),
                    ]),
                  ]
            ),
            h(
              "p",
              {
                class: ["command-sidebar-copy-status", { "is-error": copyFailed.value }],
                hidden: !copyStatus.value,
                role: "status",
                "aria-live": "polite",
                "aria-atomic": "true",
              },
              copyStatus.value
            ),
            h("div", {
              class: ["command-sidebar-resize-handle", { active: isResizing.value }],
              role: "separator",
              "aria-orientation": "vertical",
              "aria-label": "调整命令列表宽度",
              onPointerdown: handleResizeStart,
            }),
          ]
        ),
      ]);
  },
});
