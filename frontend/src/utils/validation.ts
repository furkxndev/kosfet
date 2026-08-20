const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const USERNAME_RE = /^[a-z0-9_.]+$/;

/** RFC-lite email check, good enough for a client-side guard. */
export function isValidEmail(email: string | null | undefined): boolean {
  const value = (email ?? '').trim();
  return value.length >= 5 && value.length <= 255 && EMAIL_RE.test(value);
}

/** 3–32 characters, lowercase letters, digits, `_` and `.` only. */
export function isValidUsername(username: string | null | undefined): boolean {
  const value = (username ?? '').trim();
  return value.length >= 3 && value.length <= 32 && USERNAME_RE.test(value);
}

/** Turkish-language list of unmet password requirements. Empty ⇒ valid. */
export function passwordIssues(pw: string | null | undefined): string[] {
  const value = pw ?? '';
  const issues: string[] = [];
  if (value.length < 8) issues.push('En az 8 karakter olmalı');
  if (!/\d/.test(value)) issues.push('En az 1 rakam içermeli');
  if (!/[a-zA-ZçğıöşüÇĞİÖŞÜ]/.test(value)) issues.push('En az 1 harf içermeli');
  return issues;
}

export function isValidPassword(pw: string | null | undefined): boolean {
  return passwordIssues(pw).length === 0;
}

/** 1–64 characters after trimming. */
export function isValidDisplayName(name: string | null | undefined): boolean {
  const value = (name ?? '').trim();
  return value.length >= 1 && value.length <= 64;
}

/** Turkish message for an invalid email, or null when valid. */
export function emailIssue(email: string | null | undefined): string | null {
  if (!(email ?? '').trim()) return 'E-posta gerekli';
  return isValidEmail(email) ? null : 'Geçerli bir e-posta girin';
}

/** Turkish message for an invalid username, or null when valid. */
export function usernameIssue(username: string | null | undefined): string | null {
  const value = (username ?? '').trim();
  if (!value) return 'Kullanıcı adı gerekli';
  if (value.length < 3 || value.length > 32) return 'Kullanıcı adı 3-32 karakter olmalı';
  if (!USERNAME_RE.test(value)) return 'Sadece küçük harf, rakam, nokta ve alt çizgi kullanın';
  return null;
}
