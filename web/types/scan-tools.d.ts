interface ImportMetaEnv {
  /** Where the site serves FreeSurfer's sphere-registration tools (public/scan-tools/); unset in tests. */
  readonly SCAN_TOOLS: string | undefined;
  /** The commit the site is built from, `-dirty` with uncommitted changes; unset in tests. */
  readonly PLANUM_COMMIT: string | undefined;
}
