export type ReferenceExportFormat = "bibtex" | "ris" | "markdown" | "csv";

function cleanField(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function escapeBibTeX(value: string): string {
  return value.replace(/([\\{}])/g, "\\$1");
}

function makeCiteKey(ref: ItemBaseInfo, index: number, used: Set<string>): string {
  const firstAuthor = cleanField(ref.authors?.[0] || "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .pop() || "ref";
  const authorPart = firstAuthor.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "ref";
  const yearPart = cleanField(ref.year).match(/\d{4}/)?.[0] || "nd";
  const titleWord = (cleanField(ref.title || ref.text).match(/[a-zA-Z0-9]{3,}/)?.[0] || `item${index + 1}`).toLowerCase();
  const base = `${authorPart}${yearPart}${titleWord}`;
  let key = base;
  let suffix = 2;
  while (used.has(key)) {
    key = `${base}_${suffix++}`;
  }
  used.add(key);
  return key;
}

export function formatReferencesAsBibTeX(refs: ItemBaseInfo[]): string {
  const used = new Set<string>();
  return refs
    .map((ref, idx) => {
      const key = makeCiteKey(ref, idx, used);
      const entryType = ref.type === "book" ? "book" : ref.type === "conferencePaper" ? "inproceedings" : "article";
      const fields: Array<[string, string]> = [];
      const title = cleanField(ref.title || ref.text);
      if (title) fields.push(["title", `{${escapeBibTeX(title)}}`]);
      if (ref.authors?.length) {
        fields.push(["author", ref.authors.map((a) => escapeBibTeX(cleanField(a))).filter(Boolean).join(" and ")]);
      }
      const year = cleanField(ref.year).match(/\d{4}/)?.[0];
      if (year) fields.push(["year", year]);
      const venue = cleanField(ref.publicationVenue);
      if (venue) fields.push([entryType === "inproceedings" ? "booktitle" : "journal", escapeBibTeX(venue)]);
      if (ref.volume) fields.push(["volume", escapeBibTeX(cleanField(ref.volume))]);
      if (ref.issue) fields.push(["number", escapeBibTeX(cleanField(ref.issue))]);
      if (ref.pages) fields.push(["pages", escapeBibTeX(cleanField(ref.pages))]);
      const doi = cleanField(ref.identifiers?.DOI);
      if (doi) fields.push(["doi", escapeBibTeX(doi)]);
      const url = cleanField(ref.url || (doi ? `https://doi.org/${doi}` : ""));
      if (url) fields.push(["url", escapeBibTeX(url)]);
      const body = fields.map(([k, v]) => `  ${k} = {${v}}`).join(",\n");
      return `@${entryType}{${key},\n${body}\n}`;
    })
    .join("\n\n");
}

export function formatReferencesAsRIS(refs: ItemBaseInfo[]): string {
  return refs
    .map((ref) => {
      const lines: string[] = [];
      const ty = ref.type === "book" ? "BOOK" : ref.type === "conferencePaper" ? "CONF" : "JOUR";
      lines.push(`TY  - ${ty}`);
      const title = cleanField(ref.title || ref.text);
      if (title) lines.push(`TI  - ${title}`);
      for (const author of ref.authors || []) {
        const cleaned = cleanField(author);
        if (cleaned) lines.push(`AU  - ${cleaned}`);
      }
      const year = cleanField(ref.year).match(/\d{4}/)?.[0];
      if (year) lines.push(`PY  - ${year}`);
      const venue = cleanField(ref.publicationVenue);
      if (venue) lines.push(`JO  - ${venue}`);
      if (ref.volume) lines.push(`VL  - ${cleanField(ref.volume)}`);
      if (ref.issue) lines.push(`IS  - ${cleanField(ref.issue)}`);
      if (ref.pages) lines.push(`SP  - ${cleanField(ref.pages)}`);
      const doi = cleanField(ref.identifiers?.DOI);
      if (doi) lines.push(`DO  - ${doi}`);
      const url = cleanField(ref.url || (doi ? `https://doi.org/${doi}` : ""));
      if (url) lines.push(`UR  - ${url}`);
      lines.push("ER  - ");
      return lines.join("\n");
    })
    .join("\n\n");
}

export function formatReferencesAsMarkdown(refs: ItemBaseInfo[]): string {
  return refs
    .map((ref) => {
      const box = ref._item ? "[x]" : "[ ]";
      const title = cleanField(ref.title || ref.text || "Untitled");
      const authors = (ref.authors || []).slice(0, 3).map(cleanField).filter(Boolean).join(", ");
      const year = cleanField(ref.year);
      const venue = cleanField(ref.publicationVenue);
      const doi = cleanField(ref.identifiers?.DOI);
      const meta = [authors, year, venue].filter(Boolean).join(" · ");
      const badges = [
        doi ? `[DOI](https://doi.org/${doi})` : "",
        ref.oaUrl ? `[OA](${cleanField(ref.oaUrl)})` : ref.isOA ? "`OA`" : "",
        ref.retraction?.isRetracted ? "**RETRACTED**" : "",
      ].filter(Boolean).join(" ");
      return `- ${box} **${title}**${meta ? ` — ${meta}` : ""}${badges ? ` ${badges}` : ""}`;
    })
    .join("\n");
}

function escapeCSV(value: unknown): string {
  const s = cleanField(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function formatReferencesAsCSV(refs: ItemBaseInfo[]): string {
  const header = "Index,InLibrary,Title,Authors,Year,Venue,DOI,Citations,OA,Retracted";
  const rows = refs.map((ref, idx) =>
    [
      idx + 1,
      ref._item ? "Yes" : "No",
      ref.title || ref.text || "",
      (ref.authors || []).join("; "),
      ref.year || "",
      ref.publicationVenue || "",
      ref.identifiers?.DOI || "",
      (ref as any).citationCount ?? "",
      ref.isOA || ref.oaUrl ? "Yes" : "No",
      ref.retraction?.isRetracted ? "Yes" : "No",
    ]
      .map(escapeCSV)
      .join(","),
  );
  return [header, ...rows].join("\n");
}

export function formatReferences(refs: ItemBaseInfo[], format: ReferenceExportFormat): string {
  if (format === "bibtex") return formatReferencesAsBibTeX(refs);
  if (format === "ris") return formatReferencesAsRIS(refs);
  if (format === "markdown") return formatReferencesAsMarkdown(refs);
  return formatReferencesAsCSV(refs);
}

export async function exportReferencesToFile(
  refs: ItemBaseInfo[],
  format: ReferenceExportFormat,
  win: Window,
  baseName = "refflow-references",
): Promise<boolean> {
  const extMap: Record<ReferenceExportFormat, { ext: string; filter: string }> = {
    bibtex: { ext: "bib", filter: "BibTeX (*.bib)" },
    ris: { ext: "ris", filter: "RIS (*.ris)" },
    markdown: { ext: "md", filter: "Markdown (*.md)" },
    csv: { ext: "csv", filter: "CSV (*.csv)" },
  };
  const meta = extMap[format];
  const content = formatReferences(refs, format);
  const FilePicker = (Zotero as any).FilePicker || (globalThis as any).FilePicker;
  if (!FilePicker) return false;
  const fp = new FilePicker();
  fp.init(win, `Export ${format.toUpperCase()}`, fp.modeSave);
  fp.defaultString = `${baseName}.${meta.ext}`;
  fp.defaultExtension = meta.ext;
  fp.appendFilter(meta.filter, `*.${meta.ext}`);
  const rv = await fp.show();
  if (rv !== fp.returnOK && rv !== fp.returnReplace) return false;
  await Zotero.File.putContentsAsync(fp.file, content);
  return true;
}
