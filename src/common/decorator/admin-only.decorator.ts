import { SetMetadata } from '@nestjs/common';

export const ADMIN_ONLY_KEY = 'adminOnly';

/** Chỉ `role='admin'`; permission không thay được. Bắt buộc cho mọi controller `/api/admin/*` */
export const AdminOnly = () => SetMetadata(ADMIN_ONLY_KEY, true);
