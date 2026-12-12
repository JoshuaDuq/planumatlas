/** A file's path under the folder chosen or dropped, or its name where it was given alone. */
export const pathOf = (file: File): string =>
  file.webkitRelativePath ||
  (file as File & { _webkitRelativePath?: string })._webkitRelativePath ||
  file.name;
