import { UserEntityDTO } from '@spalx/iam-pkg';

import { RoleName } from '@/common/constants/auth.constants';
import { User } from '@/interfaces/user.interface';

export function toUser(entity: UserEntityDTO): User {
  const email = typeof entity.meta.email === 'string' ? entity.meta.email : '';
  const name = typeof entity.meta.name === 'string' ? entity.meta.name : '';
  return {
    id: entity.id,
    name: name || email,
    email,
    is_admin: entity.roles.some((role) => role.name === RoleName.Admin),
  };
}
