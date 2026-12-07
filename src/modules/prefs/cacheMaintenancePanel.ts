import { config } from "../../../package.json";
import { cacheSetting, cacheSettings } from "../cacheMaintenance";

export function bindCacheMaintenancePanel(
  root: Element,
  win: Window,
  signal: AbortSignal,
  onSaved: () => void,
  onDependenciesChanged: () => void,
): {
  inputs: HTMLInputElement[];
  capacityInputs: HTMLInputElement[];
  updateUsage: () => void;
  updateLocation: () => void;
  unsubscribe?: () => void;
} {
  const key = (name: string) => `${config.addonRef}.${name}`;
  const inputs = Array.from(root.querySelectorAll("[data-cache-duration]")) as unknown as HTMLInputElement[];
  const capacityInputs = Array.from(root.querySelectorAll("[data-cache-capacity]")) as unknown as HTMLInputElement[];
  const usage = root.querySelector<HTMLElement>(`#${config.addonRef}-cache-usage`);
  const summaryCache = root.querySelector<HTMLElement>(`#${config.addonRef}-summary-cache`);
  const clean = root.querySelector<HTMLButtonElement>(`#${config.addonRef}-cache-clean`);
  const clearAllBtn = root.querySelector<HTMLButtonElement>(`#${config.addonRef}-cache-clear-all`);
  const location = root.querySelector<HTMLInputElement>(`#${config.addonRef}-cache-path`);
  const openFolder = root.querySelector<HTMLButtonElement>(`#${config.addonRef}-cache-folder`);
  const storage = addon.views?.storage;

  const updateUsage = () => {
    if (signal.aborted || !storage) return;
    const value = storage.cacheUsage;
    const args = JSON.stringify({
      items: value.items,
      maxItems: value.maxItems,
      used: (value.bytes / 1048576).toFixed(2),
      limit: value.maxBytes / 1048576,
      index: (value.indexBytes / 1024).toFixed(1),
      evicted: storage.metrics.evictions,
      expired: storage.metrics.expired,
      skipped: storage.metrics.skipped,
    });
    if (usage) {
      usage.setAttribute(
        "data-l10n-id",
        `${config.addonRef}-${!value.persistent ? "cache-usage-memory" : value.writeFailed ? "cache-usage-failed" : "cache-usage"}`,
      );
      usage.setAttribute("data-l10n-args", args);
    }
    if (summaryCache) {
      summaryCache.setAttribute("data-l10n-id", `${config.addonRef}-summary-cache-value`);
      summaryCache.setAttribute(
        "data-l10n-args",
        JSON.stringify({ items: value.items, used: (value.bytes / 1048576).toFixed(2) }),
      );
    }
  };

  const updateLocation = () => {
    const directory = storage?.directory;
    if (location) {
      location.value = directory || "";
      location.title = directory || "";
    }
    if (openFolder) openFolder.disabled = !directory;
  };

  const unsubscribe = storage?.subscribe(updateUsage);

  clean?.addEventListener(
    "click",
    async () => {
      clean.disabled = true;
      try {
        await storage?.maintain();
        await storage?.flush();
        onSaved();
      } catch (error) {
        Zotero.logError(error as Error);
      } finally {
        if (!signal.aborted) {
          clean.disabled = false;
          updateUsage();
        }
      }
    },
    { signal },
  );

  clearAllBtn?.addEventListener(
    "click",
    async () => {
      const confirmFn = (win as any).confirm as ((msg?: string) => boolean) | undefined;
      if (typeof confirmFn === "function" && !confirmFn("Clear all cached RefFlow reference lists?")) return;
      clearAllBtn.disabled = true;
      try {
        await storage?.clearAll();
        await storage?.flush();
        onSaved();
      } catch (error) {
        Zotero.logError(error as Error);
      } finally {
        if (!signal.aborted) {
          clearAllBtn.disabled = false;
          updateUsage();
        }
      }
    },
    { signal },
  );

  openFolder?.addEventListener(
    "click",
    () => {
      try {
        if (storage?.directory) Zotero.launchFile(storage.directory);
      } catch (error) {
        Zotero.logError(error as Error);
      }
    },
    { signal },
  );

  for (const input of inputs) {
    input.addEventListener(
      "change",
      () => {
        if (!input.disabled && input.validity.valid && Number.isInteger(input.valueAsNumber)) {
          Zotero.Prefs.set(key(input.dataset.cacheDuration!), input.valueAsNumber);
          onSaved();
        }
        onDependenciesChanged();
      },
      { signal },
    );
  }

  for (const input of capacityInputs) {
    input.addEventListener(
      "change",
      () => {
        if (!input.disabled && input.validity.valid && Number.isInteger(input.valueAsNumber)) {
          Zotero.Prefs.set(key(input.dataset.cacheCapacity!), input.valueAsNumber);
          onSaved();
        }
        onDependenciesChanged();
      },
      { signal },
    );
  }

  void storage?.lock?.promise?.then?.(() => {
    if (!signal.aborted) {
      updateUsage();
      updateLocation();
    }
  });

  return { inputs, capacityInputs, updateUsage, updateLocation, unsubscribe };
}

export function syncCacheInputs(
  inputs: HTMLInputElement[],
  capacityInputs: HTMLInputElement[],
  enabled: boolean,
  pdf: boolean,
  online: boolean,
): void {
  const key = (name: string) => `${config.addonRef}.${name}`;
  for (const input of capacityInputs) {
    input.value = String(cacheSetting(input.dataset.cacheCapacity as keyof typeof cacheSettings));
    input.disabled = !enabled;
  }
  for (const input of inputs) {
    const name = input.dataset.cacheDuration!;
    input.value = String(Zotero.Prefs.get(key(name)));
    input.disabled = !(name === "partialMinutes" ? pdf || online : name === "pdfDays" ? pdf : online);
  }
}
