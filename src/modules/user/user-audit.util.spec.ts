import { userChangeEntries } from './user-audit.util';

const before = { id: 'u1', role: 'user', status: 'active' as const, permissions: [1, 2] };

describe('userChangeEntries', () => {
  it('records nothing when the patch changes nothing, permission order included', () => {
    expect(userChangeEntries(before, {})).toEqual([]);
    expect(userChangeEntries(before, { role: 'user', status: 'active', permissions: [2, 1] })).toEqual([]);
  });

  it('records lock and access change separately', () => {
    expect(userChangeEntries(before, { status: 'disabled', role: 'admin' })).toEqual([
      { action: 'USER_LOCKED', targetType: 'user', targetId: 'u1' },
      { action: 'USER_ACCESS_CHANGED', targetType: 'user', targetId: 'u1', metadata: { role: { from: 'user', to: 'admin' } } },
    ]);
  });
});
