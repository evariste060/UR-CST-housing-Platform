import { randomUUID } from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { PrivateStorage } from './privateStorage';
import type { Storage } from './storage';

/** Cloudflare R2 speaks the S3 API. These settings come from apps/api/.env. */
export interface R2Settings {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
}

const CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

const PRIVATE_KEY = /^[0-9a-f-]{36}\.(pdf|jpg|png)$/;

export function r2Client({ accountId, accessKeyId, secretAccessKey }: R2Settings) {
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

/** Listing and roommate photos, in a bucket with a public address. */
export function r2Storage(client: S3Client, bucket: string, publicUrl: string): Storage {
  const base = `${publicUrl.replace(/\/+$/, '')}/`;

  return {
    async save(data, extension) {
      const key = `listings/${randomUUID()}.${extension}`;
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: data,
          ContentType: CONTENT_TYPES[extension] ?? 'application/octet-stream',
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      return `${base}${key}`;
    },

    async remove(url) {
      // Demo photos and anything else not kept here are left alone.
      if (!url.startsWith(`${base}listings/`)) return;
      await client
        .send(new DeleteObjectCommand({ Bucket: bucket, Key: url.slice(base.length) }))
        .catch(() => undefined);
    },
  };
}

/** Identity documents and report evidence, in a bucket with no public address. */
export function r2PrivateStorage(client: S3Client, bucket: string): PrivateStorage {
  return {
    async save(data, extension) {
      const key = `${randomUUID()}.${extension}`;
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: data,
          ContentType: CONTENT_TYPES[extension] ?? 'application/octet-stream',
        }),
      );
      return key;
    },

    async read(key) {
      if (!PRIVATE_KEY.test(key)) return null;
      try {
        const object = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!object.Body) return null;
        return Buffer.from(await object.Body.transformToByteArray());
      } catch {
        return null;
      }
    },

    async remove(key) {
      if (!PRIVATE_KEY.test(key)) return;
      await client
        .send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
        .catch(() => undefined);
    },
  };
}
