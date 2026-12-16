import { z } from 'zod';

import { CapacitySchema, SandboxSchema } from '@/dto/deployer-event.dto';

export type Sandbox = z.infer<typeof SandboxSchema>;

export type SandboxView = Sandbox & { is_owner: boolean };

export type Capacity = z.infer<typeof CapacitySchema>;
