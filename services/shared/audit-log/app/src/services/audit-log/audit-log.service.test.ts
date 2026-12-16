import { LogDTO } from '@spalx/audit-log-pkg';

import appDataSource from '@/common/db/app-data-source';
import AuditLogEntity from '@/entities/audit-log/audit-log.entity';
import AuditLogTokenEntity from '@/entities/audit-log-token/audit-log-token.entity';
import { tokenHash } from '@/common/token-hash';
import auditLogService from './audit-log.service';

jest.mock('@/common/db/app-data-source', () => ({
  __esModule: true,
  default: { transaction: jest.fn(), getRepository: jest.fn() },
}));

const SAVED_ID = 'a1b2c3d4-0000-4000-8000-000000000001';

interface InsertChain {
  insert: jest.Mock;
  into: jest.Mock;
  values: jest.Mock;
  orIgnore: jest.Mock;
  execute: jest.Mock;
}

function buildInsertChain(): InsertChain {
  const chain = {} as InsertChain;
  chain.insert = jest.fn(() => chain);
  chain.into = jest.fn(() => chain);
  chain.values = jest.fn(() => chain);
  chain.orIgnore = jest.fn(() => chain);
  chain.execute = jest.fn().mockResolvedValue({});
  return chain;
}

const entityManager = { save: jest.fn(), createQueryBuilder: jest.fn() };
let chain: InsertChain;

function buildLog(overrides: Partial<LogDTO> = {}): LogDTO {
  return {
    author: { id: 'user-7', name: 'Dana' },
    action: 'customer.update',
    ...overrides,
  };
}

function savedLog(): AuditLogEntity {
  expect(entityManager.save).toHaveBeenCalledTimes(1);
  expect(entityManager.save.mock.calls[0][0]).toBe(AuditLogEntity);
  return entityManager.save.mock.calls[0][1] as AuditLogEntity;
}

beforeEach(() => {
  jest.clearAllMocks();
  chain = buildInsertChain();
  entityManager.save.mockImplementation(async (_target: unknown, log: AuditLogEntity) =>
    Object.assign(log, { id: SAVED_ID })
  );
  entityManager.createQueryBuilder.mockReturnValue(chain);
  jest.mocked(appDataSource.transaction).mockImplementation(async (run) => run(entityManager as never) as never);
});

describe('AuditLogService - createLog', () => {
  describe('should_save_the_log_when_it_has_only_the_required_fields', () => {
    it('should save the author and the action, and nothing else', async () => {
      // Act
      await auditLogService.createLog(buildLog());

      // Assert
      const log = savedLog();
      expect(log).toBeInstanceOf(AuditLogEntity);
      expect(log.author_id).toBe('user-7');
      expect(log.author_name).toBe('Dana');
      expect(log.action).toBe('customer.update');
      expect(log.target_id).toBeUndefined();
      expect(log.date).toBeUndefined();
      expect(log.meta).toBeUndefined();
      expect(entityManager.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('should_save_every_given_field_when_they_are_present', () => {
    it('should save the target, the date and the meta', async () => {
      const date = new Date('2026-10-19T10:00:00.000Z');

      await auditLogService.createLog(
        buildLog({ target_id: 'customer-42', date, meta: { plan: '200GB', price: 49.9 } })
      );

      expect(savedLog()).toMatchObject({ target_id: 'customer-42', date, meta: { plan: '200GB', price: 49.9 } });
    });

    it('should leave out an empty target', async () => {
      await auditLogService.createLog(buildLog({ target_id: '' }));

      expect(savedLog().target_id).toBeUndefined();
    });
  });

  describe('should_insert_the_tokens_for_the_saved_log_when_there_are_some', () => {
    it('should insert one hashed row per token, ignoring duplicates, inside the same transaction', async () => {
      // Act
      await auditLogService.createLog(buildLog({ tokens: ['Dana ', '0501234567'] }));

      // Assert
      expect(appDataSource.transaction).toHaveBeenCalledTimes(1);
      expect(chain.insert).toHaveBeenCalledTimes(1);
      expect(chain.into).toHaveBeenCalledWith(AuditLogTokenEntity);
      expect(chain.values).toHaveBeenCalledWith([
        { logId: SAVED_ID, tokenValue: tokenHash('dana') },
        { logId: SAVED_ID, tokenValue: tokenHash('0501234567') },
      ]);
      expect(chain.orIgnore).toHaveBeenCalledTimes(1);
      expect(chain.execute).toHaveBeenCalledTimes(1);
    });

    it('should_skip_tokens_that_hold_no_value', async () => {
      // Act
      await auditLogService.createLog(buildLog({ tokens: ['  ', '[object Object]', 'dana'] }));

      // Assert
      expect(chain.values).toHaveBeenCalledWith([{ logId: SAVED_ID, tokenValue: tokenHash('dana') }]);
    });

    it('should_insert_nothing_when_no_token_holds_a_value', async () => {
      // Act
      await auditLogService.createLog(buildLog({ tokens: ['', '[object object]'] }));

      // Assert
      expect(entityManager.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('should insert nothing for an empty token list', async () => {
      await auditLogService.createLog(buildLog({ tokens: [] }));

      expect(entityManager.createQueryBuilder).not.toHaveBeenCalled();
    });
  });

  describe('should_fail_when_the_database_fails', () => {
    it('should reject when the log cannot be saved, and insert no tokens', async () => {
      const error = new Error('null value in column "action"');
      entityManager.save.mockRejectedValueOnce(error);

      await expect(auditLogService.createLog(buildLog({ tokens: ['dana'] }))).rejects.toBe(error);
      expect(entityManager.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('should reject when the tokens cannot be inserted', async () => {
      const error = new Error('value too long for type character varying(255)');
      chain.execute.mockRejectedValueOnce(error);

      await expect(auditLogService.createLog(buildLog({ tokens: ['x'] }))).rejects.toBe(error);
    });
  });
});
