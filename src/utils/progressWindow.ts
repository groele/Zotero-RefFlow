type LineUpdate = {
  text?: string;
  progress?: number;
  type?: "default" | "success" | "fail" | "connectedpapers";
};

type ProgressOptions = {
  window?: Window;
  closeTime?: number;
  signal?: AbortSignal;
};

/** Native ItemProgress queues updates until load, including the initial text.
 * A progress display must never interrupt a transaction or close another plugin's UI.
 */
export class RefFlowProgress {
  private static readonly pending = new Set<RefFlowProgress>();
  private popup?: Zotero.ProgressWindow;
  private line?: _ZoteroTypes.ItemProgress;
  private closed = false;
  private shown = false;
  private readonly abort = () => this.close();

  constructor(headline: string, private readonly options: ProgressOptions = {}) {
    if (options.signal?.aborted || options.window?.closed) {
      this.closed = true;
      return;
    }
    try {
      this.popup = new Zotero.ProgressWindow({ window: options.window, closeOnClick: true });
      this.popup.changeHeadline(headline);
    } catch (error) {
      this.closed = true;
      Zotero.logError(error instanceof Error ? error : new Error(String(error)));
    }
  }

  private update(action: (popup: Zotero.ProgressWindow) => void) {
    if (this.closed || !this.popup) return this;
    if (this.options.window?.closed || this.options.signal?.aborted) return this.close();
    try { action(this.popup); }
    catch (error) {
      this.close();
      Zotero.logError(error instanceof Error ? error : new Error(String(error)));
    }
    return this;
  }

  createLine(data: LineUpdate) {
    return this.update(popup => {
      this.line = new popup.ItemProgress("journalArticle", data.text ?? "");
      this.changeLine({ type: data.type, progress: data.progress });
    });
  }

  changeLine({ text, type, progress }: LineUpdate) {
    return this.update(() => {
      if (!this.line) return;
      if (text !== undefined) this.line.setText(text);
      if (type === "fail") this.line.setError();
      else if (type === "success") this.line.setProgress(100);
      else if (progress !== undefined && Number.isFinite(progress)) {
        this.line.setProgress(Math.max(0, Math.min(100, progress)));
      }
    });
  }

  changeHeadline(text: string) {
    return this.update(popup => popup.changeHeadline(text));
  }

  show() {
    return this.update(popup => {
      if (this.shown || !popup.show()) return;
      this.shown = true;
      const delay = this.options.closeTime ?? 5000;
      if (delay >= 0) popup.startCloseTimer(delay);
      else {
        RefFlowProgress.pending.add(this);
        this.options.signal?.addEventListener("abort", this.abort, { once: true });
      }
    });
  }

  private detach() {
    RefFlowProgress.pending.delete(this);
    this.options.signal?.removeEventListener("abort", this.abort);
  }

  startCloseTimer(ms: number) {
    if (ms <= 0) return this.close();
    this.detach();
    return this.update(popup => popup.startCloseTimer(ms));
  }

  close(): this {
    if (this.closed) return this;
    this.closed = true;
    this.detach();
    try { if (this.shown) this.popup?.close(); }
    catch (error) { Zotero.logError(error instanceof Error ? error : new Error(String(error))); }
    this.popup = undefined;
    this.line = undefined;
    return this;
  }

  static shutdown() {
    for (const progress of this.pending) progress.close();
  }
}
