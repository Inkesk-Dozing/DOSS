export function sanitizeObjectKey(rawKey) {
  const cleaned = String(rawKey || '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\\+/g, '/')
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('/');
  return cleaned;
}
