import { config } from "../../../package.json";
import { syncCacheInputs } from "./cacheMaintenancePanel";

export const RESETTABLE_PREFS: ReadonlyArray<readonly [string, boolean | number | string]> = [
  ["enable", true],
  ["prioritySource", "Auto"],
  ["autoRefresh", false],
  ["notAutoRefreshItemTypes", "book, letter, note"],
  ["isShowTip", true],
  ["ctrlClickTranslate", true],
  ["showTipAfterMillisecond", 233],
  ["shadeMillisecond", 233],
  ["removeTipAfterMillisecond", 500],
  ["tipBackgroundColor", "#ffffff"],
  ["tipTitleColor", "#2270d9"],
  ["cacheEnabled", true],
  ["backup.auto",true],
  ["backup.hours",24],
  ["backup.keep",11],
  ["backup.includeCache",false],
  ["referenceDays", 30],
  ["pdfDays", 30],
  ["neighborhoodDays", 30],
  ["partialMinutes", 15],
  ["cacheMaxMiB", 8],
  ["cacheMaxItems", 250],
  ["savePDFReferences", true],
  ["saveAPIReferences", true],
  ["notInLibarayOpacity", "1"],
  ["graphView.enable", false],
  ["graphView.height", "400px"],
  ["sortBy", "Original"],
  ["type", "References"],
  ["downloadOA", false],
  ["showSourceDetails", true],
  ["showFilterBar", true],
  ["showCardOABadge", true],
  ["showCardQuickCopy", true],
  ["cardDensity", "standard"],
  ["numberFormat", "dot"],
  ["numberCustomTemplate", "[{n}]"],
  ["tipUseNativeTheme", true],
  ["autoEnrichPdfDOIs", false],
  ["readerSelectionPopup", true],
  ["tipAutoFetchAbstract", false],
  ["import.createSubCollection", true],
  ["import.createManifestNote", true],
  ["import.resolveMissingDOI", true],
  ["import.allowMetadataWithoutDOI", false],
  ["import.downloadOAOnSingle", false],
  ["import.autoTag", ""],
  ["quickAction.copy-text", true],
  ["quickAction.copy-doi", true],
  ["quickAction.copy-url", true],
  ["quickAction.open", true],
  ["quickAction.import-selected", true],
  ["quickAction.import-all", true],
  ["quickAction.rollback", true],
];

const TIP_CHILD_IDS = [
  "show-tip-after-millisecond",
  "tip-native-theme",
  "tip-auto-abstract",
  "ctrl-click-translate",
  "tip-background-color-picker",
  "tip-background-color",
  "tip-title-color-picker",
  "tip-title-color",
  "shade-millisecond",
  "remove-tip-after-millisecond",
];

const TIP_CUSTOM_COLOR_IDS = [
  "tip-background-color-picker",
  "tip-background-color",
  "tip-title-color-picker",
  "tip-title-color",
];

const MIRRORED_CHECKBOXES: ReadonlyArray<readonly [string, string]> = [
  ["overview-auto-refresh", "autoRefresh"],
  ["auto-refresh", "autoRefresh"],
  ["overview-cache-enabled", "cacheEnabled"],
  ["cacheEnabled", "cacheEnabled"],
  ["overview-is-show-tip", "isShowTip"],
  ["is-show-tip", "isShowTip"],
  ["tip-native-theme", "tipUseNativeTheme"],
  ["overview-graph-enable", "graphView.enable"],
  ["graph-view-enable", "graphView.enable"],
  ["save-pdf-references", "savePDFReferences"],
  ["save-api-references", "saveAPIReferences"],
];

function setControlDisabled(el: Element | null, disabled: boolean): void {
  if (!el) return;
  el.toggleAttribute("disabled", disabled);
  if ("disabled" in el) (el as HTMLInputElement).disabled = disabled;
}

function setContainerDisabled(root: Element, id: string, disabled: boolean): void {
  const el = root.querySelector(`#${id}`);
  if (el) el.setAttribute("data-disabled", String(disabled));
}

function setBannerVisible(root: Element, id: string, visible: boolean): void {
  const el = root.querySelector<HTMLElement>(`#${id}`);
  if (!el) return;
  el.hidden = !visible;
  el.toggleAttribute?.("hidden", !visible);
}

export function setStatusFeedback(root: Element, l10nSuffix: string): void {
  const pill = root.querySelector<HTMLElement>(`#${config.addonRef}-prefs-status`);
  if (pill) pill.setAttribute("data-l10n-id", `${config.addonRef}-${l10nSuffix}`);
}

export function bindPreferenceDependencies(
  root: Element,
  win: Window,
  signal: AbortSignal,
  cacheInputs: HTMLInputElement[],
  capacityInputs: HTMLInputElement[],
  onKeyBadgesRefresh: () => void,
): { updateDependencies: () => void; observers: symbol[] } {
  const key = (name: string) => `${config.addonRef}.${name}`;
  const byId = <T extends Element = HTMLElement>(suffix: string) =>
    root.querySelector<T>(`#${config.addonRef}-${suffix}`) ??
    (win.document.getElementById(`${config.addonRef}-${suffix}`) as T | null);

  const switches = ["save-pdf-references", "save-api-references"].map((id) => byId(id));
  const autoRefreshChild = byId<HTMLInputElement>("not-auto-refresh-item-types");
  const numberFormatSel = byId<HTMLSelectElement>("number-format");
  const numberCustomInput = byId<HTMLInputElement>("number-custom");
  const graphHeightInput = byId<HTMLInputElement>("graph-view-height");
  const opacityInput = byId<HTMLInputElement>("not-in-library-opacity");
  const opacityOutput = byId<HTMLOutputElement>("not-in-library-opacity-val");
  const colorSyncCallbacks: Array<() => void> = [];

  const updateOpacityDisplay = () => {
    if (!opacityInput || !opacityOutput) return;
    const percent = Math.round(Number(opacityInput.value || 1) * 100);
    opacityOutput.setAttribute("data-l10n-id", `${config.addonRef}-range-percent`);
    opacityOutput.setAttribute("data-l10n-args", JSON.stringify({ percent }));
    if (!(win.document as any).l10n) opacityOutput.textContent = `${percent}%`;
  };

  const syncMirroredCheckboxes = () => {
    for (const [elId, prefName] of MIRRORED_CHECKBOXES) {
      const cb = byId<HTMLInputElement>(elId);
      if (!cb) continue;
      const val = prefName === "autoRefresh" || prefName === "graphView.enable"
        ? Zotero.Prefs.get(key(prefName)) === true
        : Zotero.Prefs.get(key(prefName)) !== false;
      cb.checked = val;
      cb.toggleAttribute("checked", val);
    }
  };

  const updateDependencies = () => {
    syncMirroredCheckboxes();
    const cacheOn = Zotero.Prefs.get(key("cacheEnabled")) !== false;
    const pdf = cacheOn && Zotero.Prefs.get(key("savePDFReferences")) !== false;
    const online = cacheOn && Zotero.Prefs.get(key("saveAPIReferences")) !== false;
    for (const control of switches) setControlDisabled(control, !cacheOn);
    syncCacheInputs(cacheInputs, capacityInputs, cacheOn, pdf, online);
    setContainerDisabled(root, "zrf-sub-cache", !cacheOn);
    setBannerVisible(root, "zrf-off-cache", !cacheOn);

    const autoRefreshOn = Zotero.Prefs.get(key("autoRefresh")) === true;
    setControlDisabled(autoRefreshChild, !autoRefreshOn);
    setContainerDisabled(root, "zrf-sub-auto-refresh", !autoRefreshOn);

    const rawGraphHeight = String(Zotero.Prefs.get(key("graphView.height")) ?? "400px");
    const parsedGraphHeight = Number.parseInt(rawGraphHeight, 10);
    if (graphHeightInput && Number.isFinite(parsedGraphHeight)) {
      graphHeightInput.value = String(parsedGraphHeight);
    }
    const graphOn = Zotero.Prefs.get(key("graphView.enable")) === true;
    setControlDisabled(graphHeightInput, !graphOn);
    setContainerDisabled(root, "zrf-sub-graph", !graphOn);

    const tipOn = Zotero.Prefs.get(key("isShowTip")) !== false;
    const tipNative = Zotero.Prefs.get(key("tipUseNativeTheme")) === true;
    for (const id of TIP_CHILD_IDS) setControlDisabled(byId(id), !tipOn);
    if (tipOn && tipNative) {
      for (const id of TIP_CUSTOM_COLOR_IDS) setControlDisabled(byId(id), true);
    }
    setContainerDisabled(root, "zrf-sub-tip", !tipOn);
    setBannerVisible(root, "zrf-off-tip", !tipOn);

    const isCustomNum = String(Zotero.Prefs.get(key("numberFormat")) || "dot") === "custom";
    setControlDisabled(numberCustomInput, !isCustomNum);
    setContainerDisabled(root, "zrf-sub-number-custom", !isCustomNum);
  };

  const onNumberFormatChange = () => {
    const val = String((numberFormatSel as any)?.selectedItem?.getAttribute?.("value") ?? numberFormatSel?.value ?? "dot");
    Zotero.Prefs.set(key("numberFormat"), val);
    updateDependencies();
    setStatusFeedback(root, "prefs-status-saved");
  };
  numberFormatSel?.addEventListener("command", onNumberFormatChange, { signal });
  numberFormatSel?.addEventListener("change", onNumberFormatChange, { signal });

  graphHeightInput?.addEventListener(
    "change",
    () => {
      if (!graphHeightInput.disabled && graphHeightInput.validity.valid && Number.isInteger(graphHeightInput.valueAsNumber)) {
        const clamped = Math.min(1600, Math.max(200, graphHeightInput.valueAsNumber));
        graphHeightInput.value = String(clamped);
        Zotero.Prefs.set(key("graphView.height"), `${clamped}px`);
        setStatusFeedback(root, "prefs-status-saved");
      }
    },
    { signal },
  );

  for (const [elId, prefName] of MIRRORED_CHECKBOXES) {
    const cb = byId<HTMLInputElement>(elId);
    const onToggle = () => {
      if (cb && typeof cb.checked === "boolean") {
        Zotero.Prefs.set(key(prefName), cb.checked);
        setStatusFeedback(root, "prefs-status-saved");
      }
      updateDependencies();
    };
    cb?.addEventListener("command", onToggle, { signal });
    cb?.addEventListener("change", onToggle, { signal });
  }

  opacityInput?.addEventListener("input", updateOpacityDisplay, { signal });
  opacityInput?.addEventListener("change", () => {
    updateOpacityDisplay();
    setStatusFeedback(root, "prefs-status-saved");
  }, { signal });
  updateOpacityDisplay();

  const bindColorPair = (textId: string, pickerId: string) => {
    const textInput = root.querySelector<HTMLInputElement>(textId);
    const pickerInput = root.querySelector<HTMLInputElement>(pickerId);
    if (!textInput || !pickerInput) return;
    const syncToPicker = () => {
      const val = textInput.value.trim();
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(val)) {
        pickerInput.value = val.length === 4 ? `#${val[1]}${val[1]}${val[2]}${val[2]}${val[3]}${val[3]}` : val;
      }
    };
    const syncToText = () => {
      textInput.value = pickerInput.value;
      textInput.dispatchEvent(new Event("change", { bubbles: true }));
      setStatusFeedback(root, "prefs-status-saved");
    };
    syncToPicker();
    colorSyncCallbacks.push(syncToPicker);
    textInput.addEventListener("input", syncToPicker, { signal });
    textInput.addEventListener("change", syncToPicker, { signal });
    pickerInput.addEventListener("input", syncToText, { signal });
    pickerInput.addEventListener("change", syncToText, { signal });
  };
  bindColorPair(`#${config.addonRef}-tip-background-color`, `#${config.addonRef}-tip-background-color-picker`);
  bindColorPair(`#${config.addonRef}-tip-title-color`, `#${config.addonRef}-tip-title-color-picker`);

  const resetBtn = byId<HTMLButtonElement>("reset-defaults");
  const resetStatus = byId<HTMLElement>("reset-status");
  resetBtn?.addEventListener(
    "click",
    () => {
      for (const [name, defaultValue] of RESETTABLE_PREFS) {
        Zotero.Prefs.set(key(name), defaultValue);
        const controls = Array.from(
          root.querySelectorAll(`[preference="extensions.zotero.${config.addonRef}.${name}"]`) as unknown as Iterable<HTMLElement>,
        );
        for (const control of controls) {
          if (!control) continue;
          const tag = control.tagName?.toLowerCase();
          if (tag === "checkbox" || (control as HTMLInputElement).type === "checkbox") {
            (control as HTMLInputElement).checked = Boolean(defaultValue);
            control.toggleAttribute("checked", Boolean(defaultValue));
          } else if (tag === "input" && (control as HTMLInputElement).type === "number" && typeof defaultValue === "string") {
            const parsed = Number.parseInt(defaultValue, 10);
            (control as HTMLInputElement).value = Number.isFinite(parsed) ? String(parsed) : defaultValue;
          } else if ("value" in control) {
            (control as HTMLInputElement).value = String(defaultValue);
          }
        }
      }
      for (const syncColor of colorSyncCallbacks) syncColor();
      updateOpacityDisplay();
      updateDependencies();
      onKeyBadgesRefresh();
      setStatusFeedback(root, "prefs-status-saved");
      if (resetStatus) {
        resetStatus.setAttribute("data-l10n-id", `${config.addonRef}-reset-done`);
        if (!(win.document as any).l10n) resetStatus.textContent = "reset-done";
      }
    },
    { signal },
  );

  const observedKeys = [
    "cacheEnabled",
    "savePDFReferences",
    "saveAPIReferences",
    "autoRefresh",
    "isShowTip",
    "tipUseNativeTheme",
    "numberFormat",
    "graphView.enable",
    ...cacheInputs.map((el) => el.dataset.cacheDuration!),
    ...capacityInputs.map((el) => el.dataset.cacheCapacity!),
  ];
  const observers = observedKeys.map((name) => Zotero.Prefs.registerObserver(key(name), updateDependencies));
  updateDependencies();
  return { updateDependencies, observers };
}
