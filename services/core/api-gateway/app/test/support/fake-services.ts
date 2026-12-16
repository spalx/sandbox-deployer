import { randomUUID } from 'crypto';
import { auditLogService, LogDTO } from '@spalx/audit-log-pkg';
import { emailDeliveryService, SendEmailDTO } from '@spalx/email-delivery-pkg';
import { authService, CreateMFATokenDTO, RefreshTokenDTO, userService } from '@spalx/iam-pkg';
import { BadRequestError, NotFoundError, UnauthorizedError } from '@spalx/rest-pkg';

import { DeployerRefusalError } from '@/common/errors/deployer-refusal.error';
import { ServiceUnavailableError } from '@/common/errors/service-unavailable.error';
import { Sandbox } from '@/interfaces/sandbox.interface';
import { User } from '@/interfaces/user.interface';
import deployerService from '@/services/deployer/deployer.service';
import { ADMIN_ID, buildCapacity, buildIamUser, buildSandbox, buildUser, OTHER_ID } from './factories';
import { accessTokenFor, iamKeySet } from './iam-keys';

export const CODE = 'code-1';

// Stands in for iam, email-delivery, audit-log and the deployer, with the rules of theirs the gateway relies on.
export class FakeServices {
  users: User[] = [
    buildUser(),
    buildUser({ id: OTHER_ID, name: 'Otto Other', email: 'other@example.com' }),
    buildUser({ id: ADMIN_ID, name: 'Ada Admin', email: 'admin@example.com', is_admin: true }),
  ];
  sandboxes: Sandbox[] = [];
  emails: SendEmailDTO[] = [];
  auditLog: LogDTO[] = [];
  deployerIsDown = false;
  freeSpots = 3;
  readonly sessions = new Map<string, string>();
  readonly challenges = new Map<string, string>();

  install(): void {
    this.installIam();
    this.installDeployer();
    jest.spyOn(emailDeliveryService, 'sendEmail').mockImplementation(async (email) => void this.emails.push(email));
    jest.spyOn(auditLogService, 'createLog').mockImplementation(async (entry) => void this.auditLog.push(entry));
  }

  private installIam(): void {
    jest.spyOn(authService, 'getJWKS').mockImplementation(() => iamKeySet());
    jest.spyOn(authService, 'authenticate').mockImplementation(async ({ identity }) => {
      const user = this.userBy((candidate) => candidate.email === identity);
      const challengeId = randomUUID();
      this.challenges.set(challengeId, user.id);
      return { challenge_id: challengeId, mfa_code: CODE };
    });
    jest.spyOn(authService, 'createToken').mockImplementation(async (data) => {
      const { challenge_id, mfa_code } = data as CreateMFATokenDTO;
      const userId = this.challenges.get(challenge_id);
      if (!userId || mfa_code !== CODE) {
        throw new NotFoundError('Auth code not found');
      }
      this.challenges.delete(challenge_id);
      return this.startSession(userId);
    });
    jest.spyOn(authService, 'refreshToken').mockImplementation(async ({ refresh_token }: RefreshTokenDTO) => {
      const userId = this.endSession(refresh_token);
      if (!this.users.some((user) => user.id === userId)) {
        throw new UnauthorizedError('Invalid refresh token');
      }
      return this.startSession(userId);
    });
    jest.spyOn(authService, 'revokeToken').mockImplementation(async ({ refresh_token }) => {
      this.endSession(refresh_token);
    });

    jest
      .spyOn(userService, 'getUser')
      .mockImplementation(async ({ id, identity }) =>
        buildIamUser(this.userBy((user) => user.id === id || user.email === identity))
      );
    jest.spyOn(userService, 'getUsers').mockImplementation(async () => ({
      results: this.users.map(buildIamUser),
      count: this.users.length,
    }));
    jest.spyOn(userService, 'createUser').mockImplementation(async ({ identities, meta, roles }) => {
      if (this.users.some((user) => user.email === identities[0])) {
        throw new BadRequestError('User already exists');
      }
      const user = buildUser({
        id: randomUUID(),
        email: identities[0],
        name: String(meta?.name),
        is_admin: roles.includes('admin'),
      });
      this.users.push(user);
      return buildIamUser(user);
    });
    jest.spyOn(userService, 'deleteUser').mockImplementation(async ({ id }) => {
      this.users = this.users.filter((user) => user.id !== id);
    });
  }

  private installDeployer(): void {
    const answer = <T>(give: () => T): Promise<T> =>
      this.deployerIsDown
        ? Promise.reject(new ServiceUnavailableError(new Error('connect ECONNREFUSED')))
        : new Promise((resolve) => resolve(give()));

    jest
      .spyOn(deployerService, 'getCapacity')
      .mockImplementation(() =>
        answer(() => buildCapacity({ used: this.sandboxes.length, free: this.freeSpots, total: 3 }))
      );
    jest
      .spyOn(deployerService, 'getBranches')
      .mockImplementation(() =>
        answer(() => ({ default_branch: 'main', branches: [{ name: 'main', commit: '0123abc' }] }))
      );
    jest
      .spyOn(deployerService, 'getDataSets')
      .mockImplementation(() =>
        answer(() => ({
          data_sets: [{ name: 'large-shop', title: 'Large shop', description: 'A year of orders', requires: [] }],
        }))
      );
    jest
      .spyOn(deployerService, 'getSandboxes')
      .mockImplementation((viewerId) =>
        answer(() => this.sandboxes.filter((sandbox) => sandbox.is_public || sandbox.owner.id === viewerId))
      );
    jest
      .spyOn(deployerService, 'getSandbox')
      .mockImplementation((id, viewerId) => answer(() => this.visible(id, viewerId)));
    jest.spyOn(deployerService, 'createSandbox').mockImplementation(({ owner, branch, is_public, data_sets = [] }) =>
      answer(() => {
        if (this.freeSpots === 0) {
          throw new DeployerRefusalError(409, 'No spot is free');
        }
        this.freeSpots -= 1;
        const sandbox = buildSandbox({
          id: randomUUID(),
          slug: 'newslug1',
          owner,
          branch: branch ?? 'main',
          is_public,
          data_sets,
          status: 'queued',
        });
        this.sandboxes.push(sandbox);
        return sandbox;
      })
    );
    jest
      .spyOn(deployerService, 'updateSandbox')
      .mockImplementation((id, viewerId, isPublic) =>
        answer(() => Object.assign(this.owned(id, viewerId), { is_public: isPublic }))
      );
    jest.spyOn(deployerService, 'deploySandbox').mockImplementation((id, viewerId, { branch, data_sets }) =>
      answer(() => {
        const sandbox = this.owned(id, viewerId);
        if (!['running', 'failed'].includes(sandbox.status)) {
          throw new DeployerRefusalError(409, 'A deployment is in progress');
        }
        return Object.assign(sandbox, {
          status: 'queued',
          branch: branch ?? sandbox.branch,
          data_sets: data_sets ?? sandbox.data_sets,
        });
      })
    );
    jest
      .spyOn(deployerService, 'destroySandbox')
      .mockImplementation((id, viewerId) =>
        answer(() => Object.assign(this.owned(id, viewerId), { status: 'destroying' }))
      );
    jest.spyOn(deployerService, 'destroyUserSandboxes').mockImplementation((ownerId) =>
      answer(() => {
        const before = this.sandboxes.length;
        this.sandboxes = this.sandboxes.filter((sandbox) => sandbox.owner.id !== ownerId);
        return { count: before - this.sandboxes.length };
      })
    );
    jest.spyOn(deployerService, 'getDeploymentLog').mockImplementation((id, viewerId, after = 0) =>
      answer(() => {
        this.visible(id, viewerId);
        const parts = [1, 2, 3].map((sequence) => ({ sequence, text: `line ${sequence}` }));
        return { deployment_id: 'deployment-1', parts: parts.filter((part) => part.sequence > after) };
      })
    );
    jest.spyOn(deployerService, 'checkAccess').mockImplementation((slug, viewerId) =>
      answer(() => {
        const sandbox = this.sandboxes.find((candidate) => candidate.slug === slug);
        const allowed = sandbox?.status === 'running' && (sandbox.is_public || sandbox.owner.id === viewerId);
        return { allowed, sandbox_id: sandbox?.id ?? null };
      })
    );
  }

  private userBy(matches: (user: User) => boolean): User {
    const user = this.users.find(matches);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return user;
  }

  private visible(id: string, viewerId: string): Sandbox {
    const sandbox = this.sandboxes.find((candidate) => candidate.id === id);
    if (!sandbox || (!sandbox.is_public && sandbox.owner.id !== viewerId)) {
      throw new DeployerRefusalError(404, 'Sandbox not found');
    }
    return sandbox;
  }

  private owned(id: string, viewerId: string): Sandbox {
    const sandbox = this.visible(id, viewerId);
    if (sandbox.owner.id !== viewerId) {
      throw new DeployerRefusalError(403, 'Only the owner may do this');
    }
    return sandbox;
  }

  private async startSession(userId: string): Promise<{ access_token: string; refresh_token: string }> {
    const refreshToken = randomUUID();
    this.sessions.set(refreshToken, userId);
    return { access_token: await accessTokenFor(userId), refresh_token: refreshToken };
  }

  private endSession(refreshToken: string): string {
    const userId = this.sessions.get(refreshToken);
    if (!userId) {
      throw new NotFoundError('Refresh token not found');
    }
    this.sessions.delete(refreshToken);
    return userId;
  }
}
