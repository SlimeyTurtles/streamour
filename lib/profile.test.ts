import { describe, expect, it } from 'vitest';
import { sniffImageType, toPublicUser } from './profile';

describe('sniffImageType', () => {
  it('recognises JPEG, PNG and WebP by their magic bytes', () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe('image/jpeg');
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]))).toBe('image/png');
    const webp = new Uint8Array(16);
    webp.set([...'RIFF'].map(c => c.charCodeAt(0)), 0);
    webp.set([...'WEBP'].map(c => c.charCodeAt(0)), 8);
    expect(sniffImageType(webp)).toBe('image/webp');
  });

  it('rejects everything else, including SVG and HTML', () => {
    expect(sniffImageType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">'))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode('<!doctype html><script>'))).toBeNull();
    expect(sniffImageType(new Uint8Array([]))).toBeNull();
  });
});

describe('toPublicUser', () => {
  it('exposes no email and versions the avatar URL', () => {
    const user = { id: 'u1', username: 'avinh', displayName: 'Avinh', avatar: 'abc', email: 'secret@example.com' };
    const result = toPublicUser(user);
    expect(result).toEqual({ id: 'u1', username: 'avinh', displayName: 'Avinh', avatarUrl: '/api/avatar/u1?v=abc' });
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  it('has no avatar URL without a picture', () => {
    expect(toPublicUser({ id: 'u1', username: null, displayName: 'Owner', avatar: null }).avatarUrl).toBeNull();
  });
});
