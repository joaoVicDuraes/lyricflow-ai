/// <reference types="vite/client" />

export function hasDebugQueryFlag(search?: string): boolean {
  if (!search) return false;
  try {
    return new URLSearchParams(search).get('debug') === '1';
  } catch {
    return false;
  }
}

export function isDebugPanelEnabled(isDev: boolean, search?: string): boolean {
  return Boolean(isDev) || hasDebugQueryFlag(search);
}
