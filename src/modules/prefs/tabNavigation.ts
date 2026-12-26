import { config } from "../../../package.json";

export function bindTabNavigation(
  root: Element,
  signal: AbortSignal,
  onPrefEnabled: (prefName: string) => void,
): { selectTab: (tabId: string, focusTab?: boolean) => void } {
  const tabs = Array.from(root.querySelectorAll('[role="tab"]')) as unknown as HTMLButtonElement[];
  const panels = Array.from(root.querySelectorAll('[role="tabpanel"]')) as unknown as HTMLElement[];

  const selectTab = (tabId: string, focusTab = false) => {
    for (const tab of tabs) {
      const active = tab.getAttribute("data-zrf-tab") === tabId;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      tab.classList?.toggle?.("is-active", active);
      if (active && focusTab) tab.focus?.();
    }
    for (const panel of panels) {
      const hidden = panel.getAttribute("data-zrf-panel") !== tabId;
      panel.hidden = hidden;
      if (!hidden && !panel.hasAttribute?.("data-visited")) {
        const first = panel.querySelector?.("details");
        if (first) first.open = true;
        panel.setAttribute("data-visited", "true");
      }
      panel.toggleAttribute?.("hidden", hidden);
    }
  };

  tabs.forEach((tab, idx) => {
    tab.addEventListener(
      "click",
      () => selectTab(tab.getAttribute("data-zrf-tab") || "overview"),
      { signal },
    );
    tab.addEventListener(
      "keydown",
      (event: Event) => {
        const ev = event as KeyboardEvent;
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(ev.key)) return;
        ev.preventDefault();
        const next =
          ev.key === "Home"
            ? 0
            : ev.key === "End"
              ? tabs.length - 1
              : (idx + (ev.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
        selectTab(tabs[next]?.getAttribute("data-zrf-tab") || "overview", true);
      },
      { signal },
    );
  });

  for (const btn of Array.from(root.querySelectorAll("[data-zrf-jump]")) as unknown as HTMLElement[]) {
    btn.addEventListener(
      "click",
      () => {
        const target = btn.getAttribute("data-zrf-jump");
        if (target) selectTab(target);
      },
      { signal },
    );
  }

  for (const btn of Array.from(root.querySelectorAll("[data-zrf-enable-pref]")) as unknown as HTMLElement[]) {
    const prefName = btn.getAttribute("data-zrf-enable-pref");
    if (!prefName) continue;
    btn.addEventListener(
      "click",
      () => {
        Zotero.Prefs.set(`${config.addonRef}.${prefName}`, true);
        onPrefEnabled(prefName);
      },
      { signal },
    );
  }

  return { selectTab };
}
