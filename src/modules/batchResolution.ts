import type Utils from './utils';
import CitationVerifier from './verifier';
import { workIdentity } from './workIdentity';

interface ResolutionContext {
  libraryID: number;
  utils: Utils;
  resolveMissingDOI?: boolean;
  signal?: AbortSignal;
  checkStopped: () => void;
  translate: (doi: string) => Promise<unknown>;
  progress: (done: number, total: number, doi?: string) => void;
}

type Prepared = { metadata?: unknown; error?: unknown };

/** Resolve each original identity once. A title, an arXiv ID and a known DOI
 * may ultimately describe the same paper, so the native lookup has its own key. */
export async function prepareBatchReferences(refs: ItemBaseInfo[], ctx: ResolutionContext) {
  const groups = new Map<string, ItemBaseInfo[]>();
  const prepared = new Map<ItemBaseInfo, Prepared>();
  const translations = new Map<string, Promise<unknown>>();
  for (const ref of refs) {
    const key = workIdentity(ref);
    const group = groups.get(key);
    if (group) group.push(ref);
    else groups.set(key, [ref]);
  }
  const queue = [...groups.values()];
  let cursor = 0, done = 0;

  const local = (ref: ItemBaseInfo) =>
    ctx.utils.searchLibraryItem({ ...ref, _item: undefined }, ctx.libraryID);

  async function resolve(group: ItemBaseInfo[]): Promise<Prepared> {
    const ref = group[0];
    // A cold index is not evidence of absence. Query the operation's library
    // before sending its title to a provider or scheduling native translation.
    if (await local(ref)) return {};
    ctx.checkStopped();
    let doi = CitationVerifier.normalizeDOI(ref.identifiers?.DOI);
    const title = (ref.title || ref.text || '').trim();
    if (!doi && ctx.resolveMissingDOI && title.length >= 6) {
      const info = await ctx.utils.API?.resolveWork(title, ref.authors?.[0], ref.year, ctx.signal);
      ctx.checkStopped();
      doi = CitationVerifier.normalizeDOI(info?.doi || (info as { DOI?: string } | undefined)?.DOI);
      if (doi) {
        for (const alias of group) {
          alias.identifiers = { ...alias.identifiers, DOI: doi };
          if (!alias.oaUrl && info?.oaUrl) alias.oaUrl = info.oaUrl;
        }
        if (await local(ref)) return {};
        ctx.checkStopped();
      }
    }
    if (!doi) return {};
    let task = translations.get(doi);
    if (!task) {
      task = ctx.translate(doi);
      translations.set(doi, task);
    }
    return { metadata: await task };
  }

  async function worker() {
    while (cursor < queue.length) {
      ctx.checkStopped();
      const group = queue[cursor++];
      let result: Prepared;
      try { result = await resolve(group); }
      catch (error) {
        ctx.checkStopped();
        if ((error as Error)?.name === 'AbortError') throw error;
        result = { error };
      }
      ctx.checkStopped();
      for (const ref of group) prepared.set(ref, result);
      ctx.progress(++done, queue.length, CitationVerifier.normalizeDOI(group[0].identifiers?.DOI));
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
  return prepared;
}
