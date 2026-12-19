export function isPublicPrivacyPath(path: string): boolean {
  return path === '/matriculacion' || path === '/politica-privacidad' || /^\/aviso-privacidad\/[^/]+$/.test(path);
}
