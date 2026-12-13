/**
 * Every file under what was dropped, folders walked to any depth. The entries are taken in the drop
 * handler (`item.webkitGetAsEntry()`); they stay readable after it, which the items do not. Each
 * file carries its path as `_webkitRelativePath`, where a file chosen with a folder input has
 * `webkitRelativePath`, so that same-named files of different folders stay apart.
 */
export async function droppedFiles(entries: readonly FileSystemEntry[]): Promise<File[]> {
  const files: File[] = [];
  const walk = async (entry: FileSystemEntry, folder: string): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) =>
        (entry as FileSystemFileEntry).file(resolve, reject),
      );
      Object.defineProperty(file, '_webkitRelativePath', { value: folder + file.name });
      files.push(file);
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // A reader gives a folder's entries a batch at a time, and an empty batch at the end.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
        reader.readEntries(resolve, reject),
      );
      if (!batch.length) return;
      for (const child of batch) await walk(child, `${folder}${entry.name}/`);
    }
  };
  for (const entry of entries) await walk(entry, '');
  return files;
}
