'use client';

import { useState } from 'react';

const COLORS = ['#b91c1c', '#c2410c', '#a16207', '#15803d', '#0f766e', '#1d4ed8', '#6d28d9', '#be185d'];

function colorFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return COLORS[Math.abs(hash) % COLORS.length];
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const letters = words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[words.length - 1][0];
  return letters.toUpperCase();
}

/** A round profile picture, or the person's initials on a colour of their own. */
export default function Avatar({
  name,
  url,
  size = 36,
  className = '',
}: {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const style = { width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.4)) };

  if (url && failedUrl !== url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- served by our own API, already tiny
      <img
        src={url}
        alt=""
        style={style}
        className={`rounded-full object-cover shrink-0 bg-gray-800 ${className}`}
        onError={() => setFailedUrl(url)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...style, backgroundColor: colorFor(name) }}
      className={`rounded-full shrink-0 inline-flex items-center justify-center font-semibold text-white select-none ${className}`}
    >
      {initials(name)}
    </span>
  );
}
