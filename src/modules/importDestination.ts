/** Validate live host objects at the write boundary, not just at menu time. */
export function writableItem(item: Zotero.Item, libraryID: number): boolean {
  if (!item || item.libraryID !== libraryID || item.deleted || (item as Zotero.Item & { inTrash?: boolean }).inTrash)
    return false;
  return !item.id || typeof item.isEditable !== "function" || item.isEditable();
}

export function writableLibrary(libraryID: number, files = false): boolean {
  const library = Zotero.Libraries.get(libraryID);
  return Boolean(library && library.editable && library.libraryType !== "feed" && (!files || library.filesEditable));
}

export function canImportAttachment(url: string, item: Zotero.Item, libraryID: number): boolean {
  if (!writableLibrary(libraryID, true) || !writableItem(item, libraryID) || !item.id) return false;
  try {
    const link = new URL(url);
    return (link.protocol === "https:" || link.protocol === "http:") &&
      !link.username && !link.password && !item.getAttachments().length;
  } catch {
    return false;
  }
}
