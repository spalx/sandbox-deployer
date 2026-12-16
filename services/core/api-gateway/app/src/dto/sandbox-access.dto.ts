import { z } from 'zod';

export const SandboxSlugSchema = z.string().regex(/^[a-z0-9]{1,63}$/);

export const EnterSandboxSchema = z.object({ ticket: z.string().min(1).max(128) });

// What a pass's token holds.
export const SandboxPassSchema = z.object({ sub: z.string().min(1), slug: SandboxSlugSchema });

export const SandboxTicketSchema = z.object({
  userId: z.string().min(1),
  slug: SandboxSlugSchema,
  isHttps: z.boolean(),
});
