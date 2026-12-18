import { isTokenVersionCurrent } from './auth.util';

describe('isTokenVersionCurrent', () => {
  it('accepts a token of the same generation as the user', () => {
    expect(isTokenVersionCurrent({ tv: 2 }, { tokenVersion: 2 })).toBe(true);
  });

  it('treats a token without `tv` as generation 0', () => {
    expect(isTokenVersionCurrent({}, { tokenVersion: 0 })).toBe(true);
    expect(isTokenVersionCurrent({}, { tokenVersion: 1 })).toBe(false);
  });

  it('rejects a token of another generation', () => {
    expect(isTokenVersionCurrent({ tv: 1 }, { tokenVersion: 2 })).toBe(false);
    expect(isTokenVersionCurrent({ tv: 3 }, { tokenVersion: 2 })).toBe(false);
  });
});
