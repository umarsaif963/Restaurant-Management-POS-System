import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

/**
 * Local image storage for uploaded profile pictures.
 *
 * Files live under `server/uploads` and are served read-only at
 * `/api/uploads`. The database keeps the public URL (the same URL-string
 * approach used for menu images and the restaurant logo).
 */

const SERVER_ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));

/** Absolute path of the uploads directory served at `/api/uploads`. */
export const UPLOADS_ROOT = path.join(SERVER_ROOT, 'uploads');

const AVATAR_DIR = path.join(UPLOADS_ROOT, 'avatars');
const AVATAR_URL_PREFIX = '/api/uploads/avatars/';
const LOGO_DIR = path.join(UPLOADS_ROOT, 'restaurant-logos');
const LOGO_URL_PREFIX = '/api/uploads/restaurant-logos/';

/** Maximum accepted avatar size (bytes) — matches the client check. */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
/** Maximum accepted restaurant logo size (bytes) — matches the client check. */
export const MAX_LOGO_BYTES = 2 * 1024 * 1024;

type AllowedImage = 'jpg' | 'png' | 'webp';

/**
 * Detect the real image type from the file signature. The filename and the
 * client-provided Content-Type are never trusted.
 */
function detectImageType(buffer: Buffer): AllowedImage | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

/** Validate an uploaded avatar and return its real file type. */
export function assertAvatarBuffer(buffer: unknown): AllowedImage {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw ApiError.badRequest('Select an image to upload');
  }
  if (buffer.length > MAX_AVATAR_BYTES) {
    throw new ApiError(413, 'Image is too large. Maximum size is 2 MB.');
  }
  const type = detectImageType(buffer);
  if (!type) {
    throw new ApiError(415, 'Unsupported image. Use a JPG, PNG or WEBP file.');
  }
  return type;
}

/** Validate an uploaded restaurant logo and return its real file type. */
export function assertLogoBuffer(buffer: unknown): AllowedImage {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw ApiError.badRequest('Select an image to upload');
  }
  if (buffer.length > MAX_LOGO_BYTES) {
    throw new ApiError(413, 'Image is too large. Maximum size is 2 MB.');
  }
  const type = detectImageType(buffer);
  if (!type) {
    throw new ApiError(415, 'Unsupported image. Use a JPG, PNG or WEBP file.');
  }
  return type;
}

function publicBaseUrl(): string {
  return env.SERVER_URL.replace(/\/+$/, '');
}

/** Save an avatar and return the public URL stored on the user. */
export async function saveAvatar(buffer: Buffer, type: AllowedImage): Promise<string> {
  await mkdir(AVATAR_DIR, { recursive: true });
  const filename = `${randomUUID()}.${type}`;
  await writeFile(path.join(AVATAR_DIR, filename), buffer, { mode: 0o644 });
  return `${publicBaseUrl()}${AVATAR_URL_PREFIX}${filename}`;
}

/** Remove a previously stored avatar file. Ignores non-local and missing files. */
export async function deleteAvatarFile(avatarUrl: string | null | undefined): Promise<void> {
  if (!avatarUrl) return;
  let pathname: string;
  try {
    pathname = new URL(avatarUrl).pathname;
  } catch {
    // Not an absolute URL (e.g. a legacy external value): nothing local to remove.
    return;
  }
  if (!pathname.startsWith(AVATAR_URL_PREFIX)) return;
  const filename = path.basename(pathname);
  if (!filename || filename !== pathname.slice(AVATAR_URL_PREFIX.length)) return;
  await unlink(path.join(AVATAR_DIR, filename)).catch(() => undefined);
}

/** Save a restaurant logo and return the public URL stored on the restaurant. */
export async function saveRestaurantLogo(buffer: Buffer, type: AllowedImage): Promise<string> {
  await mkdir(LOGO_DIR, { recursive: true });
  const filename = `${randomUUID()}.${type}`;
  await writeFile(path.join(LOGO_DIR, filename), buffer, { mode: 0o644 });
  return `${publicBaseUrl()}${LOGO_URL_PREFIX}${filename}`;
}

/** Remove a previously stored restaurant logo file. Ignores non-local and missing files. */
export async function deleteRestaurantLogoFile(logoUrl: string | null | undefined): Promise<void> {
  if (!logoUrl) return;
  let pathname: string;
  try {
    pathname = new URL(logoUrl).pathname;
  } catch {
    return;
  }
  if (!pathname.startsWith(LOGO_URL_PREFIX)) return;
  const filename = path.basename(pathname);
  if (!filename || filename !== pathname.slice(LOGO_URL_PREFIX.length)) return;
  await unlink(path.join(LOGO_DIR, filename)).catch(() => undefined);
}
