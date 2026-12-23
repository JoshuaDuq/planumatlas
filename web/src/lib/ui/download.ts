/** An object URL is kept this long after its download starts, as FileSaver.js does: revoked sooner, some browsers lose the file. */
const REVOKE_AFTER_MS = 40_000;

/** Offers `blob` as a file download. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

/** Offers `text` as a file download (native-ui.js `saveLengths`, controls.js:`download`). */
export function downloadText(text: string, filename: string, type: string): void {
  downloadBlob(new Blob([text], { type }), filename);
}

/** Offers `bytes` as a file download. */
export function downloadBytes(bytes: Uint8Array, filename: string, type: string): void {
  downloadBlob(new Blob([bytes as BlobPart], { type }), filename);
}
