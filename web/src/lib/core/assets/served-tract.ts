/** The name the site serves a published tract file under: what it holds is no longer a TRK file. */
export const servedTract = (file: string): string => file.replace(/\.trk\.gz$/, '.tract.gz');
