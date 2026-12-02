// Resized images. Posters and thumbnails in the library are whatever size
// they were saved at; pages ask for them at one of a few fixed widths through
// /api/img, which makes a small JPEG once and caches it.

/** The widths /api/img will produce. Anything else is rounded to one of them. */
export const IMAGE_WIDTHS = [160, 320, 480, 720] as const;
export type ImageWidth = (typeof IMAGE_WIDTHS)[number];

export function nearestImageWidth(requested: number): ImageWidth {
  if (!Number.isFinite(requested)) return 320;
  return IMAGE_WIDTHS.find(width => width >= requested) ?? IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1];
}

/** `/api/media/Show/thumbnail.jpg` → `/api/img/Show/thumbnail.jpg?w=320`. */
export function imageUrl(mediaUrl: string, width: ImageWidth): string {
  return `${mediaUrl.split('?')[0].replace('/api/media/', '/api/img/')}?w=${width}`;
}

/** `srcset` offering the given widths, for <img sizes="...">. */
export function imageSrcSet(mediaUrl: string, widths: readonly ImageWidth[]): string {
  return widths.map(width => `${imageUrl(mediaUrl, width)} ${width}w`).join(', ');
}

/** An episode's thumbnail URL from its video URL (same name, .jpg). */
export function episodeThumbnailUrl(videoPath: string): string {
  return videoPath.split('?')[0].replace(/\.(mkv|mp4)$/i, '.jpg');
}
