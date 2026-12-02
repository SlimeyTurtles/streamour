import { describe, expect, it } from 'vitest';
import { imageSrcSet, imageUrl, nearestImageWidth } from './images';

describe('image URLs', () => {
  it('rounds any requested width up to an allowed one', () => {
    expect(nearestImageWidth(1)).toBe(160);
    expect(nearestImageWidth(300)).toBe(320);
    expect(nearestImageWidth(5000)).toBe(720);
    expect(nearestImageWidth(NaN)).toBe(320);
  });

  it('maps media URLs to the resizing route', () => {
    expect(imageUrl('/api/media/Show/thumbnail.jpg', 320)).toBe('/api/img/Show/thumbnail.jpg?w=320');
    expect(imageSrcSet('/api/media/Show/a.jpg', [160, 320])).toBe(
      '/api/img/Show/a.jpg?w=160 160w, /api/img/Show/a.jpg?w=320 320w'
    );
  });
});
