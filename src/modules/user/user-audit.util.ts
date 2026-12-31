import type { AuditEntry } from '../audit/audit.service';
import type { User } from './user.entity';

type Access = Pick<User, 'id' | 'role' | 'status' | 'permissions'>;

/** Dòng nhật ký cho phần thật sự đổi: khoá/mở khoá, và role/permissions */
export function userChangeEntries(before: Access, patch: Partial<Omit<Access, 'id'>>): AuditEntry[] {
  const target = { targetType: 'user', targetId: before.id };
  const entries: AuditEntry[] = [];
  if (patch.status !== undefined && patch.status !== before.status) {
    entries.push({ ...target, action: patch.status === 'disabled' ? 'USER_LOCKED' : 'USER_UNLOCKED' });
  }

  const role = patch.role !== undefined && patch.role !== before.role;
  const permissions = patch.permissions !== undefined && [...patch.permissions].sort().join() !== [...before.permissions].sort().join();
  if (role || permissions) {
    entries.push({
      ...target,
      action: 'USER_ACCESS_CHANGED',
      metadata: {
        ...(role && { role: { from: before.role, to: patch.role } }),
        ...(permissions && { permissions: { from: before.permissions, to: patch.permissions } }),
      },
    });
  }
  return entries;
}
