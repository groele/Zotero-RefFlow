import { config } from "../../../package.json";
import { probeServiceHealth, type ServiceProviderId } from "../serviceHealth";

const KEY_PREFS: ReadonlyArray<readonly [string, string]> = [
  ["openalex", "openAlexKey"],
  ["semanticscholar", "semanticScholarKey"],
  ["connectedpapers", "connectedPapersKey"],
];

export function bindServicePanel(
  root: Element,
  win: Window,
  signal: AbortSignal,
  onSaved: () => void,
): { updateKeyBadges: () => void } {
  const byId = <T extends Element = HTMLElement>(suffix: string) =>
    root.querySelector<T>(`#${config.addonRef}-${suffix}`) ??
    (win.document.getElementById(`${config.addonRef}-${suffix}`) as T | null);

  const updateKeyBadges = () => {
    let configuredCount = 0;
    for (const [id, prefName] of KEY_PREFS) {
      const value = String(Zotero.Prefs.get(`${config.addonRef}.${prefName}`) || "").trim();
      const configured = Boolean(value);
      if (configured) configuredCount++;
      const pill = byId<HTMLElement>(`status-${id}`);
      if (pill && !pill.dataset?.probeActive) {
        pill.setAttribute("data-state", configured ? "configured" : "anonymous");
        pill.setAttribute(
          "data-l10n-id",
          `${config.addonRef}-key-status-${configured ? "configured" : "anonymous"}`,
        );
      }
    }
    const summaryKeys = byId<HTMLElement>("summary-keys");
    if (summaryKeys) {
      summaryKeys.setAttribute("data-l10n-id", `${config.addonRef}-summary-keys-value`);
      summaryKeys.setAttribute("data-l10n-args", JSON.stringify({ count: configuredCount }));
    }
  };

  for (const toggle of Array.from(root.querySelectorAll("[data-secret-toggle]")) as unknown as HTMLButtonElement[]) {
    toggle.addEventListener(
      "click",
      () => {
        const targetId = toggle.getAttribute("data-secret-toggle");
        const target = targetId
          ? (win.document.getElementById(targetId) as HTMLInputElement | null)
          : null;
        if (!target) return;
        const show = target.type === "password";
        target.type = show ? "text" : "password";
        toggle.setAttribute("aria-pressed", String(show));
        toggle.setAttribute("data-l10n-id", `${config.addonRef}-key-toggle-${show ? "hide" : "show"}`);
      },
      { signal },
    );
  }

  for (const [, prefName] of KEY_PREFS) {
    const selector = `[preference="extensions.zotero.${config.addonRef}.${prefName}"]`;
    for (const input of Array.from(root.querySelectorAll(selector)) as unknown as HTMLInputElement[]) {
      input.addEventListener(
        "change",
        () => {
          Zotero.Prefs.set(`${config.addonRef}.${prefName}`, input.value.trim());
          updateKeyBadges();
          onSaved();
        },
        { signal },
      );
    }
  }

  for (const btn of Array.from(root.querySelectorAll("[data-service-probe]")) as unknown as HTMLButtonElement[]) {
    const provider = btn.getAttribute("data-service-probe") as ServiceProviderId | null;
    if (!provider) continue;
    btn.addEventListener(
      "click",
      async () => {
        btn.disabled = true;
        const pill = byId<HTMLElement>(`status-${provider}`);
        if (pill) {
          pill.dataset.probeActive = "1";
          pill.setAttribute("data-state", "warn");
          pill.setAttribute("data-l10n-id", `${config.addonRef}-probe-testing`);
        }
        try {
          const result = await probeServiceHealth(provider, { signal });
          if (signal.aborted) return;
          if (pill) {
            if (result.ok) {
              pill.setAttribute("data-state", "ok");
              pill.setAttribute("data-l10n-id", `${config.addonRef}-probe-ok`);
              pill.setAttribute("data-l10n-args", JSON.stringify({ ms: result.latencyMs }));
            } else if (result.code === "rate-limited") {
              pill.setAttribute("data-state", "warn");
              pill.setAttribute("data-l10n-id", `${config.addonRef}-probe-rate-limited`);
            } else if (result.code === "unauthorized") {
              pill.setAttribute("data-state", "error");
              pill.setAttribute("data-l10n-id", `${config.addonRef}-probe-unauthorized`);
            } else {
              pill.setAttribute("data-state", "error");
              pill.setAttribute("data-l10n-id", `${config.addonRef}-probe-failed`);
            }
          }
        } finally {
          if (!signal.aborted) btn.disabled = false;
        }
      },
      { signal },
    );
  }

  updateKeyBadges();
  return { updateKeyBadges };
}
