/**
 * Every file under what was dropped, folders walked to any depth. The entries are taken in the drop
 * handler (`item.webkitGetAsEntry()`); they stay readable after it, which the items do not. Each
 * file carries its path as `_webkitRelativePath`, where a file chosen with a folder input has
 * `webkitRelativePath`, so that same-named files of different folders stay apart. A file or folder
 * within those dropped that the browser cannot read at all, as a broken link, is left out: a reader
 * that needs it names it missing. What was dropped, and a folder whose listing fails partway, reject.
 */
export async function droppedFiles(entries: readonly FileSystemEntry[]): Promise<File[]> {
  const files: File[] = [];
  // The entry API rejects with a DOMException; anything else is an error of the walk's own.
  const leftOut = (error: unknown, skips: boolean) => {
    if (!skips || !(error instanceof DOMException)) throw error;
    return null;
  };
  const walk = async (entry: FileSystemEntry, folder: string): Promise<void> => {
    const within = folder !== '';
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      ).catch((error: unknown) => leftOut(error, within));
      if (!file) return;
      Object.defineProperty(file, '_webkitRelativePath', { value: folder + file.name });
      files.push(file);
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // A reader gives a folder's entries a batch at a time, and an empty batch at the end.
    for (let first = true; ; first = false) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      ).catch((error: unknown) => leftOut(error, within && first));
      if (!batch?.length) return;
      for (const child of batch) await walk(child, `${folder}${entry.name}/`);
    }
  };
  for (const entry of entries) await walk(entry, '');
  return files;
}
