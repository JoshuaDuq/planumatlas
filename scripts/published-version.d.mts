import type { PublishedRecord } from '../web/src/lib/core/assets/published-files.ts';

type VersionedRecord = PublishedRecord & { version: string };

declare const PUBLISHED_TREES: string[];
declare function publishedRecord(publicDirectory: string, path: string): VersionedRecord;
declare function recordOf(bytes: Uint8Array, path: string): VersionedRecord;
declare function publishedFiles(publicDirectory: string): Record<string, VersionedRecord>;

export { PUBLISHED_TREES, publishedRecord, recordOf, publishedFiles };
