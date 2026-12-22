import { describe, expect, it } from 'vitest';
import { assertAvatarBuffer, MAX_AVATAR_BYTES } from '../../src/utils/uploads.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP = Buffer.concat([
  Buffer.from('RIFF'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBPVP8 '),
]);

describe('avatar upload validation', () => {
  it('accepts JPG, PNG and WEBP by their file signature', () => {
    expect(assertAvatarBuffer(PNG)).toBe('png');
    expect(assertAvatarBuffer(JPG)).toBe('jpg');
    expect(assertAvatarBuffer(WEBP)).toBe('webp');
  });

  it('rejects empty, non-image and oversized payloads', () => {
    expect(() => assertAvatarBuffer(undefined)).toThrowError(/Select an image/i);
    expect(() => assertAvatarBuffer(Buffer.from('not an image'))).toThrowError(/Unsupported image/i);
    const tooBig = Buffer.alloc(MAX_AVATAR_BYTES + 1, 0xff);
    tooBig[0] = 0xff;
    tooBig[1] = 0xd8;
    tooBig[2] = 0xff;
    expect(() => assertAvatarBuffer(tooBig)).toThrowError(/too large/i);
  });
});
