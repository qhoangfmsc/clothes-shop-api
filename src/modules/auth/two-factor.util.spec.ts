import { codeMatches, generateCode, hashCode, maskEmail, resendProblem, verifyProblem } from './two-factor.util';

const now = new Date('2026-12-31T10:00:00Z');
const ago = (ms: number) => new Date(now.getTime() - ms);
const challenge = {
  failedAttempts: 0,
  resendCount: 0,
  consumedAt: null,
  supersededAt: null,
  createdAt: ago(120_000),
  lastSentAt: ago(120_000),
  expiresAt: ago(-60_000),
};

describe('two-factor utils', () => {
  it('generates 6 digits and matches only the right code of the right challenge and secret', () => {
    expect(generateCode()).toMatch(/^\d{6}$/);
    const hash = hashCode('c1', '012345', 'secret');
    expect(codeMatches('c1', '012345', 'secret', hash)).toBe(true);
    expect(codeMatches('c1', '012346', 'secret', hash)).toBe(false);
    expect(codeMatches('c2', '012345', 'secret', hash)).toBe(false);
    expect(codeMatches('c1', '012345', 'other', hash)).toBe(false);
  });

  it('masks the email', () => {
    expect(maskEmail('boss@shop.com')).toBe('b***@shop.com');
  });

  it.each([
    [{}, null],
    [{ failedAttempts: 5 }, 'locked'],
    [{ consumedAt: now }, 'dead'],
    [{ supersededAt: now }, 'dead'],
    [{ expiresAt: now }, 'dead'],
  ])('verifyProblem(%o) = %s', (change, expected) => {
    expect(verifyProblem({ ...challenge, ...change }, now)).toBe(expected);
  });

  it.each([
    [{}, null],
    [{ expiresAt: ago(1) }, null],
    [{ failedAttempts: 5 }, 'locked'],
    [{ consumedAt: now }, 'dead'],
    [{ createdAt: ago(15 * 60_000 + 1) }, 'dead'],
    [{ resendCount: 3 }, 'limit'],
    [{ lastSentAt: ago(59_999) }, 'too-soon'],
    [{ lastSentAt: ago(60_000) }, null],
  ])('resendProblem(%o) = %s', (change, expected) => {
    expect(resendProblem({ ...challenge, ...change }, now)).toBe(expected);
  });
});
