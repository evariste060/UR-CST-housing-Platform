import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Where identity documents and report evidence live. Nothing here is ever served at a public
 * address: files are read back only through routes that check who is asking.
 */
export interface PrivateStorage {
  /** Keeps the file and returns its key. */
  save(data: Buffer, extension: string): Promise<string>;
  /** The file, or null if it is missing. */
  read(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

const KEY = /^[0-9a-f-]{36}\.(pdf|jpg|png)$/;

export function localPrivateStorage(dir: string): PrivateStorage {
  return {
    async save(data, extension) {
      await mkdir(dir, { recursive: true });
      const key = `${randomUUID()}.${extension}`;
      await writeFile(join(dir, key), data);
      return key;
    },

    async read(key) {
      // A key is always our own file name, so it can never reach outside the folder.
      if (!KEY.test(key)) return null;
      return readFile(join(dir, key)).catch(() => null);
    },

    async remove(key) {
      if (!KEY.test(key)) return;
      await unlink(join(dir, key)).catch(() => undefined);
    },
  };
}

export function memoryPrivateStorage(): PrivateStorage & { files: Map<string, Buffer> } {
  const files = new Map<string, Buffer>();
  return {
    files,
    async save(data, extension) {
      const key = `${randomUUID()}.${extension}`;
      files.set(key, data);
      return key;
    },
    async read(key) {
      return files.get(key) ?? null;
    },
    async remove(key) {
      files.delete(key);
    },
  };
}
