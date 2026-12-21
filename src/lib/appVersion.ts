const rawCode = Number(import.meta.env.VITE_APP_VERSION_CODE);

export const APP_VERSION_CODE: number =
  Number.isInteger(rawCode) && rawCode >= 1 ? rawCode : 1;

const rawName = String(import.meta.env.VITE_APP_VERSION_NAME ?? '').trim();

export const APP_VERSION_NAME: string =
  rawName.length > 0 ? rawName.slice(0, 40) : `1.0.${APP_VERSION_CODE}`;

const SAFE_HTTPS_URL_RE = /^https:\/\/[^\s<>"]+$/;

export function isSafeHttpsUrl(value: string | undefined | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 600 && SAFE_HTTPS_URL_RE.test(trimmed);
}

export function sanitizeOptionalHttpsUrl(value: string | undefined | null): string {
  if (!value) return '';
  const trimmed = value.trim().slice(0, 600);
  if (!trimmed) return '';
  if (!SAFE_HTTPS_URL_RE.test(trimmed)) {
    throw new Error('APK download link must start with https:// (no spaces or special characters).');
  }
  return trimmed;
}
