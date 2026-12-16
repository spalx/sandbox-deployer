import { z } from 'zod';

import { EmailSchema } from './auth.dto';

export const CreateUserSchema = z.object({
  email: EmailSchema,
  name: z.string('A name is required').trim().min(1, 'A name is required').max(100, 'The name is too long'),
  is_admin: z.boolean('is_admin must be true or false').default(false),
});

export const UserIdSchema = z.object({ id: z.uuid('The user id is not valid') });
