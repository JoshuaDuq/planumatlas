function save(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Offers `text` as a file download (native-ui.js `saveLengths`, controls.js:`download`). */
export function downloadText(text: string, filename: string, type: string): void {
  save(new Blob([text], { type }), filename);
}

/** Offers `bytes` as a file download. */
export function downloadBytes(bytes: Uint8Array, filename: string, type: string): void {
  save(new Blob([bytes as BlobPart], { type }), filename);
}
