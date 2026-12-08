// ?vhdebug：真機上看 App 內建瀏覽器的視窗高度變化（見 architecture/2026-12-09-inapp-webview-vh-design.md）
import { describe, expect, it } from 'vitest';
import { isVhDebug } from '../app/utils/vh-debug';

describe('isVhDebug', () => {
  it.each([
    ['?vhdebug', true],
    ['?a=1&vhdebug=1', true],
    ['', false],
    ['?vhdebugx', false],
  ])('%s → %s', (search, expected) => {
    expect(isVhDebug(search)).toBe(expected);
  });
});
