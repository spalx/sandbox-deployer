import { createHash, randomBytes } from 'crypto';

import {
  SANDBOX_TICKET_BYTES,
  SANDBOX_TICKET_EXPIRES_IN,
  SANDBOX_TICKET_KEY_PREFIX,
} from '@/common/constants/sandbox-access.constants';
import { ServiceUnavailableError } from '@/common/errors/service-unavailable.error';
import redis from '@/common/redis';
import { SandboxTicketSchema } from '@/dto/sandbox-access.dto';
import { SandboxTicket } from '@/interfaces/sandbox-access.interface';

class SandboxTicketService {
  async issue(ticket: SandboxTicket): Promise<string> {
    const value = randomBytes(SANDBOX_TICKET_BYTES).toString('base64url');
    try {
      await redis.set(this.keyOf(value), JSON.stringify(ticket), 'EX', SANDBOX_TICKET_EXPIRES_IN);
    } catch (error) {
      throw new ServiceUnavailableError(error);
    }
    return value;
  }

  // Reads and removes it in one step, so two requests at once can't both use it.
  async take(value: string): Promise<SandboxTicket | null> {
    let stored: string | null;
    try {
      stored = await redis.getdel(this.keyOf(value));
    } catch (error) {
      throw new ServiceUnavailableError(error);
    }
    return stored ? SandboxTicketSchema.parse(JSON.parse(stored)) : null;
  }

  // Hashed, so what Redis holds opens nothing.
  private keyOf(value: string): string {
    return SANDBOX_TICKET_KEY_PREFIX + createHash('sha256').update(value).digest('hex');
  }
}

export default new SandboxTicketService();
