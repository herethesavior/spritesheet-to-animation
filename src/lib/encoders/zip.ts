import { strToU8, zipSync } from 'fflate';
import type { EncodedFile } from './types';

export interface ZipOptions {
  name?: string;
  /** Optional small text files (manifest, README) added beside the frames. */
  textFiles?: Record<string, string>;
  level?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
}

/** Pack exported files into one ZIP. */
export function zipFiles(files: EncodedFile[], options: ZipOptions = {}): EncodedFile {
  const entries: Record<string, Uint8Array> = {};
  for (const file of files) {
    if (entries[file.name]) {
      throw new Error(`Duplicate file name in ZIP: ${file.name}`);
    }
    entries[file.name] = file.data;
  }
  for (const [name, text] of Object.entries(options.textFiles ?? {})) {
    if (entries[name]) {
      throw new Error(`Duplicate file name in ZIP: ${name}`);
    }
    entries[name] = strToU8(text);
  }

  const zipped = zipSync(entries, { level: options.level ?? 6 });

  return {
    name: options.name ?? 'frames.zip',
    mimeType: 'application/zip',
    data: zipped,
  };
}
