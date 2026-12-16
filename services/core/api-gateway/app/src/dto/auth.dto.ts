import { z } from 'zod';

export const EmailSchema = z
  .string('An email address is required')
  .trim()
  .toLowerCase()
  .max(254, 'The email address is too long')
  .pipe(z.email('The email address is not valid'));

export const RequestCodeSchema = z.object({ identity: EmailSchema });

export const SignInSchema = z.object({
  challenge_id: z.string('challenge_id is required').min(1, 'challenge_id is required').max(256),
  mfa_code: z.string('mfa_code is required').trim().min(1, 'mfa_code is required').max(64),
});

export type SignInDTO = z.infer<typeof SignInSchema>;
