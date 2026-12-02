// What a username, email, password and display name must look like. Pure
// functions, shared by the browser (inline hints) and the server (the check
// that counts), and tested without a database.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;
export const DISPLAY_NAME_MAX = 40;

// Names that would be confusing in a URL or a chat ("admin said...").
const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'owner', 'root', 'system', 'streamour', 'guest', 'anonymous', 'me', 'null', 'undefined',
]);

/** Usernames are stored and compared lower-case. */
export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

/** Why the (already normalized) username is not acceptable, or null. */
export function usernameError(username: string): string | null {
  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) {
    return `Username must be ${USERNAME_MIN}-${USERNAME_MAX} characters`;
  }
  if (!/^[a-z0-9_]+$/.test(username)) {
    return 'Username can only use letters, numbers and underscores';
  }
  if (!/^[a-z]/.test(username)) {
    return 'Username must start with a letter';
  }
  if (RESERVED_USERNAMES.has(username)) {
    return 'That username is not available';
  }
  return null;
}

export function emailError(email: string): string | null {
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Enter a valid email address';
  }
  return null;
}

export function passwordError(password: string): string | null {
  if (password.length < PASSWORD_MIN) {
    return `Password must be at least ${PASSWORD_MIN} characters`;
  }
  if (password.length > PASSWORD_MAX) {
    return 'Password is too long';
  }
  return null;
}

export function displayNameError(name: string): string | null {
  if (name.length === 0) {
    return 'Enter a display name';
  }
  if (name.length > DISPLAY_NAME_MAX) {
    return `Display name must be at most ${DISPLAY_NAME_MAX} characters`;
  }
  return null;
}
