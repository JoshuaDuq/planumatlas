import { readFile } from 'node:fs/promises';
import type { Read } from './scan.ts';

const ASSETS = new URL('../dist/assets/', import.meta.url);
export const read: Read = (path) => readFile(new URL(path, ASSETS), 'utf8');
