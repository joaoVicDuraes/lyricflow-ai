import {describe, it, expect} from 'vitest';
import {hasDebugQueryFlag, isDebugPanelEnabled} from './debug.js';

describe('isDebugPanelEnabled', () => {
  it('retorna false em produção sem ?debug=1', () => {
    expect(isDebugPanelEnabled(false, '')).toBe(false);
    expect(isDebugPanelEnabled(false, '?foo=bar')).toBe(false);
    expect(isDebugPanelEnabled(false, '?debug=0')).toBe(false);
    expect(isDebugPanelEnabled(false, '?debug=true')).toBe(false);
    expect(isDebugPanelEnabled(false, undefined)).toBe(false);
  });

  it('retorna true em produção apenas quando ?debug=1 está presente', () => {
    expect(isDebugPanelEnabled(false, '?debug=1')).toBe(true);
    expect(isDebugPanelEnabled(false, '?track=abc&debug=1&tab=practice')).toBe(true);
    expect(hasDebugQueryFlag('?debug=1')).toBe(true);
    expect(hasDebugQueryFlag('?debug=2')).toBe(false);
  });

  it('retorna true em desenvolvimento independentemente da query string', () => {
    expect(isDebugPanelEnabled(true, '')).toBe(true);
    expect(isDebugPanelEnabled(true, '?debug=0')).toBe(true);
    expect(isDebugPanelEnabled(true, '?debug=1')).toBe(true);
    expect(isDebugPanelEnabled(true, undefined)).toBe(true);
  });
});
