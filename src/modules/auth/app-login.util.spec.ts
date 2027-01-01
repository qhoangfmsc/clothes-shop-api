import { APP_LOGIN_STATE_PATTERN } from './app-login.constant';
import { generateState, hashState } from './app-login.util';

describe('app login state', () => {
  it('is 43 base64url characters that the claim DTO accepts, and never repeats', () => {
    const states = Array.from({ length: 100 }, generateState);

    for (const state of states) {
      expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(state).toMatch(APP_LOGIN_STATE_PATTERN);
    }
    expect(new Set(states).size).toBe(100);
  });

  it('is stored as a SHA-256 hex digest', () => {
    expect(hashState('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
