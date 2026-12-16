import { z } from 'zod';

import { SandboxPassSchema, SandboxTicketSchema } from '@/dto/sandbox-access.dto';

export type SandboxPass = z.infer<typeof SandboxPassSchema>;

export type SandboxTicket = z.infer<typeof SandboxTicketSchema>;

export interface SandboxEntry {
  pass: string;
  isHttps: boolean;
}
