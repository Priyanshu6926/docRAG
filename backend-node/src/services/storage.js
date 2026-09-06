import fs from 'fs/promises';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const bucket = process.env.S3_BUCKET;
const isObjectStorage = Boolean(bucket && process.env.S3_ENDPOINT && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY);
const client = isObjectStorage ? new S3Client({ region: process.env.S3_REGION || 'auto', endpoint: process.env.S3_ENDPOINT, credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY } }) : null;

export async function persistUpload(localPath, key, contentType = 'application/pdf') {
  if (!client) return { storageKey: key, filePath: localPath, remote: false };
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: await fs.readFile(localPath), ContentType: contentType }));
  await fs.unlink(localPath);
  return { storageKey: key, filePath: '', remote: true };
}

export async function createReadUrl(storageKey, expiresIn = 300) {
  if (!client) return null;
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: storageKey, ResponseContentType: 'application/pdf', ResponseContentDisposition: 'inline' }), { expiresIn });
}

export async function removeUpload(storageKey, localPath) {
  if (client && storageKey) return client.send(new DeleteObjectCommand({ Bucket: bucket, Key: storageKey }));
  if (localPath) await fs.unlink(localPath).catch(() => {});
}

export const usingObjectStorage = () => Boolean(client);
