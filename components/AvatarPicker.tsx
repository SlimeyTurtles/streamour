'use client';

import { useRef, useState } from 'react';
import Avatar from './Avatar';
import { Button } from './ui';

const SIZE = 256;

/** Centre-crops the chosen image to a square and shrinks it to 256px JPEG. */
async function toSquareJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot process images');
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Could not process that image'))), 'image/jpeg', 0.85);
  });
}

export default function AvatarPicker({
  name,
  url,
  onChanged,
}: {
  name: string;
  url: string | null;
  onChanged: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const blob = await toSquareJpeg(file);
      const response = await fetch('/api/me/avatar', { method: 'PUT', body: blob });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Could not save the picture');
      }
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not use that image. Try a JPEG or PNG.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await fetch('/api/me/avatar', { method: 'DELETE' });
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} url={url} size={72} />
      <div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            id="avatar-file"
            onChange={event => {
              const file = event.target.files?.[0];
              if (file) upload(file);
            }}
          />
          <Button variant="secondary" small disabled={busy} onClick={() => input.current?.click()}>
            {busy ? 'Saving…' : url ? 'Change picture' : 'Upload picture'}
          </Button>
          {url && (
            <Button variant="ghost" small disabled={busy} onClick={remove}>
              Remove
            </Button>
          )}
        </div>
        {error ? (
          <p className="text-sm text-red-400 mt-2" role="alert">
            {error}
          </p>
        ) : (
          <p className="text-xs text-gray-500 mt-2">JPEG, PNG or WebP. It is cropped to a square.</p>
        )}
      </div>
    </div>
  );
}
