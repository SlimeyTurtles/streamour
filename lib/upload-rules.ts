// Rules for uploading episode files from a browser. Pure and tested.

export const UPLOAD_EXTENSIONS = ['mkv', 'mp4', 'srt', 'vtt', 'jpg'] as const;
export const UPLOAD_ACCEPT = UPLOAD_EXTENSIONS.map(ext => `.${ext}`).join(',');
/** Largest single file: 60 GB. */
export const MAX_UPLOAD_BYTES = 60 * 1024 ** 3;
/** Largest chunk the server takes in one request. */
export const MAX_CHUNK_BYTES = 8 * 1024 * 1024;

/** Why `name` can't be the name of an uploaded file, or null if it can. */
export function uploadFileNameError(name: unknown): string | null {
  if (typeof name !== 'string' || name.trim() === '') {
    return 'The file has no name';
  }
  if (name.length > 200) {
    return 'The file name is too long';
  }
  if (name !== name.trim() || /[\\/:*?"<>|\u0000-\u001f]/.test(name) || name.startsWith('.')) {
    return 'The file name contains characters that are not allowed: / \\ : * ? " < > |';
  }
  const extension = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
  if (!(UPLOAD_EXTENSIONS as readonly string[]).includes(extension)) {
    return `Only ${UPLOAD_EXTENSIONS.map(ext => `.${ext}`).join(', ')} files can be uploaded`;
  }
  return null;
}

/** Why `size` isn't an acceptable file size, or null if it is. */
export function uploadSizeError(size: unknown): string | null {
  if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0) {
    return 'The file is empty';
  }
  if (size > MAX_UPLOAD_BYTES) {
    return 'The file is larger than 60 GB';
  }
  return null;
}
