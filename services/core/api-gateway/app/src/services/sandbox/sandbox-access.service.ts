import { logger } from '@spalx/common-loggers-pkg';

import { SANDBOX_ACCESS_TTL_MS } from '@/common/constants/sandbox-access.constants';
import { ExpiringCache } from '@/common/expiring-cache';
import { SandboxAccess } from '@/interfaces/deployer.interface';
import { SandboxEntry } from '@/interfaces/sandbox-access.interface';
import deployerService from '@/services/deployer/deployer.service';
import sandboxPassService from '@/services/sandbox/sandbox-pass.service';
import sandboxTicketService from '@/services/sandbox/sandbox-ticket.service';
import activeUserService from '@/services/user/active-user.service';

class SandboxAccessService {
  private readonly answers = new ExpiringCache<SandboxAccess>(SANDBOX_ACCESS_TTL_MS);

  // Exchanges a ticket for a pass. A ticket shown at another sandbox's address is spent, and opens nothing.
  async enter(ticket: string, slug: string): Promise<SandboxEntry | null> {
    const taken = await sandboxTicketService.take(ticket);
    if (taken?.slug !== slug) {
      return null;
    }
    return { pass: await sandboxPassService.issue({ sub: taken.userId, slug }), isHttps: taken.isHttps };
  }

  // Anything that can't be proven is refused, a service that doesn't answer included.
  async isAllowed(pass: string, slug: string): Promise<boolean> {
    try {
      const holder = await sandboxPassService.verify(pass);
      if (holder?.slug !== slug) {
        return false;
      }
      const [user, access] = await Promise.all([activeUserService.find(holder.sub), this.ask(slug, holder.sub)]);
      return user !== null && access.allowed;
    } catch (error) {
      const cause = error instanceof Error ? (error.cause ?? error) : error;
      logger.error('Could not check a sandbox pass, so it was refused', {
        slug,
        error: cause instanceof Error ? cause.message : String(cause),
      });
      return false;
    }
  }

  // Drops what is known about who may enter it. An answer still on the way may predate the change, so it goes too.
  forget({ id, slug }: { id: string; slug?: string }): void {
    this.answers.forgetWhere(
      (key, access) => access === undefined || access.sandbox_id === id || (!!slug && key.startsWith(`${slug}:`))
    );
  }

  private ask(slug: string, userId: string): Promise<SandboxAccess> {
    return this.answers.get(`${slug}:${userId}`, () => deployerService.checkAccess(slug, userId));
  }
}

export default new SandboxAccessService();
