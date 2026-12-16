import { AuditLogAction } from '@spalx/audit-log-pkg';
import {
  BadRequestError,
  GetAllRestQueryParams,
  RestFilterField,
  RestFilterFieldOperator,
  RestSortField,
} from '@spalx/rest-pkg';
import { CorrelatedMessage, TransportAdapterName } from '@spalx/transport-pkg';

import appDataSource from '@/common/db/app-data-source';
import auditLogController from '@/controllers/audit-log.controller';
import { createAuditLog } from '../factories/audit-log.factory';

interface ListQuery {
  page?: number;
  limit?: number;
  filters?: RestFilterField[];
  sort?: RestSortField[];
}

function request(query: ListQuery): CorrelatedMessage<GetAllRestQueryParams> {
  return CorrelatedMessage.create(
    'c0ffee00-0000-4000-8000-000000000001',
    AuditLogAction.GetLogs,
    TransportAdapterName.HTTP,
    { page: 1, limit: 50, fields: [], filters: [], sort: [], ...query }
  );
}

async function listActions(query: ListQuery): Promise<string[]> {
  const { results } = await auditLogController.getLogs(request(query));
  return results.map((log) => log.action);
}

function filter(name: string, operator: RestFilterFieldOperator, values: string[]): RestFilterField {
  return { name, operator, values } as RestFilterField;
}

// Four logs on four days, by two authors, with tokens the way api-gateway sends them (lowercased).
async function seed(): Promise<void> {
  await createAuditLog({
    action: 'customer.create',
    author: { id: 'u1', name: 'Dana' },
    target_id: 'customer-1',
    date: new Date('2026-10-15T08:00:00.000Z'),
    tokens: ['dana levi', '0501111111'],
  });
  await createAuditLog({
    action: 'customer.update',
    author: { id: 'u2', name: 'Noa' },
    target_id: 'customer-1',
    date: new Date('2026-10-17T08:00:00.000Z'),
    tokens: ['plan 200gb', '0501111111'],
  });
  await createAuditLog({
    action: 'line.suspend',
    author: { id: 'u1', name: 'Dana' },
    target_id: 'customer-2',
    date: new Date('2026-10-16T08:00:00.000Z'),
    tokens: ['0522222222'],
  });
  await createAuditLog({
    action: 'login',
    author: { id: 'u2', name: 'Noa' },
    date: new Date('2026-10-18T08:00:00.000Z'),
  });
}

describe('Audit-log list against the database', () => {
  beforeEach(async () => {
    await seed();
  });

  describe('sorting and pagination', () => {
    it('should list the newest date first by default', async () => {
      expect(await listActions({})).toEqual(['login', 'customer.update', 'line.suspend', 'customer.create']);
    });

    it('should sort by a requested field', async () => {
      expect(await listActions({ sort: [{ sort_by: 'action', sort_direction: 1 }] })).toEqual([
        'customer.create',
        'customer.update',
        'line.suspend',
        'login',
      ]);
    });

    it('should return the requested page and the total count', async () => {
      const { results, count } = await auditLogController.getLogs(request({ page: 2, limit: 3 }));

      expect(results.map((log) => log.action)).toEqual(['customer.create']);
      expect(count).toBe(4);
    });

    // The datasource skips pagination for a limit of -1, but the query schema refuses -1 first.
    it('should refuse a limit of -1 before the datasource sees it', async () => {
      await expect(auditLogController.getLogs(request({ limit: -1 }))).rejects.toMatchObject({
        name: 'ZodError',
        message: expect.stringContaining('limit must be greater than 0'),
      });
    });

    // The query schema accepts a query without page or limit, but the datasource can't page it.
    it('should fail on a query with no page and no limit', async () => {
      const req = CorrelatedMessage.create(
        'c0ffee00-0000-4000-8000-000000000001',
        AuditLogAction.GetLogs,
        TransportAdapterName.HTTP,
        {} as GetAllRestQueryParams
      );

      await expect(auditLogController.getLogs(req)).rejects.toThrow('Provided "skip" value is not a number');
    });

    it('should return each log as its output, with an empty meta when none was saved', async () => {
      const { results } = await auditLogController.getLogs(request({ limit: 1 }));

      expect(results).toEqual([
        { author: { id: 'u2', name: 'Noa' }, action: 'login', target_id: null, date: expect.any(Date), meta: {} },
      ]);
    });
  });

  describe('column filters', () => {
    it.each<[string, RestFilterField, string[]]>([
      [
        'action',
        filter('action', RestFilterFieldOperator.StartsWith, ['customer.']),
        ['customer.update', 'customer.create'],
      ],
      [
        'target_id',
        filter('target_id', RestFilterFieldOperator.Equal, ['customer-1']),
        ['customer.update', 'customer.create'],
      ],
      [
        "the author's id",
        filter('author_id', RestFilterFieldOperator.Equal, ['u1']),
        ['line.suspend', 'customer.create'],
      ],
      [
        'a list of author ids',
        filter('author_id', RestFilterFieldOperator.In, ['u1', 'u2']),
        ['login', 'customer.update', 'line.suspend', 'customer.create'],
      ],
      [
        'every author but one',
        filter('author_id', RestFilterFieldOperator.NotIn, ['u1']),
        ['login', 'customer.update'],
      ],
      ['the day of date', filter('date', RestFilterFieldOperator.Equal, ['2026-10-16']), ['line.suspend']],
      [
        'a range of days',
        filter('date', RestFilterFieldOperator.Between, ['2026-10-16', '2026-10-17']),
        ['customer.update', 'line.suspend'],
      ],
    ])('should filter by %s', async (_label, condition, expected) => {
      expect(await listActions({ filters: [condition] })).toEqual(expected);
    });
  });

  describe('meta filter (searches the saved tokens)', () => {
    it.each<[string, RestFilterFieldOperator, string[], string[]]>([
      ['Equal', RestFilterFieldOperator.Equal, ['Dana Levi'], ['customer.create']],
      [
        'Equal with spaces around',
        RestFilterFieldOperator.Equal,
        ['  0501111111  '],
        ['customer.update', 'customer.create'],
      ],
      ['Unequal', RestFilterFieldOperator.Unequal, ['0501111111'], ['login', 'line.suspend']],
      ['In', RestFilterFieldOperator.In, ['dana levi', '0522222222'], ['line.suspend', 'customer.create']],
      ['NotIn', RestFilterFieldOperator.NotIn, ['0501111111', '0522222222'], ['login']],
    ])('should apply %s to whole values', async (_label, operator, values, expected) => {
      expect(await listActions({ filters: [filter('meta', operator, values)] })).toEqual(expected);
    });

    it.each([
      [RestFilterFieldOperator.Contains],
      [RestFilterFieldOperator.NotContains],
      [RestFilterFieldOperator.StartsWith],
      [RestFilterFieldOperator.EndsWith],
    ])('should_refuse_%p_because_tokens_are_matched_exactly', async (operator) => {
      // Act
      const read = listActions({ filters: [filter('meta', operator, ['ab12'])] });

      // Assert
      await expect(read).rejects.toThrow(new BadRequestError('meta can only be matched exactly'));
    });

    it('should combine a meta filter with a column filter', async () => {
      expect(
        await listActions({
          filters: [
            filter('meta', RestFilterFieldOperator.Equal, ['0501111111']),
            filter('author_id', RestFilterFieldOperator.Equal, ['u2']),
          ],
        })
      ).toEqual(['customer.update']);
    });
  });

  describe('encrypted fields', () => {
    it.each([['author'], ['meta']])('should_refuse_to_sort_by_%s', async (field) => {
      // Act
      const read = listActions({ sort: [{ sort_by: field, sort_direction: 1 }] });

      // Assert
      await expect(read).rejects.toThrow(new BadRequestError(`${field} cannot be sorted: it is stored encrypted`));
    });

    it.each([
      [RestFilterFieldOperator.Contains],
      [RestFilterFieldOperator.StartsWith],
      [RestFilterFieldOperator.Unequal],
      [RestFilterFieldOperator.GreaterThan],
    ])('should_refuse_%p_on_the_author_id', async (operator) => {
      // Act
      const read = listActions({ filters: [filter('author_id', operator, ['u1'])] });

      // Assert
      await expect(read).rejects.toThrow(new BadRequestError('author_id can only be matched with Equal, In or NotIn'));
    });

    it("should_refuse_to_filter_by_the_author's_name", async () => {
      // Act
      const read = listActions({ filters: [filter('author', RestFilterFieldOperator.Equal, ['Dana'])] });

      // Assert
      await expect(read).rejects.toThrow(new BadRequestError('Unknown filter field author'));
    });
  });

  describe('declared names', () => {
    it("should list one record's entries in id order", async () => {
      const byId = await appDataSource.query<{ action: string }[]>(
        `SELECT action FROM audit_logs WHERE target_id = $1 ORDER BY id`,
        ['customer-1']
      );

      const actions = await listActions({
        filters: [filter('target_id', RestFilterFieldOperator.Equal, ['customer-1'])],
        sort: [{ sort_by: 'id', sort_direction: 1 }],
      });

      expect(actions).toHaveLength(2);
      expect(actions).toEqual(byId.map((row) => row.action));
    });

    it('should pass a meta value that looks like SQL as a token to match', async () => {
      expect(await listActions({ filters: [filter('meta', RestFilterFieldOperator.Equal, ["x' OR '1'='1"])] })).toEqual(
        []
      );
    });

    it('should refuse a crafted filter name', async () => {
      const name = 'id = id OR 1=1 --';

      const read = listActions({ filters: [filter(name, RestFilterFieldOperator.Equal, ['x'])] });

      await expect(read).rejects.toThrow(new BadRequestError(`Unknown filter field ${name}`));
    });

    it('should refuse a sort name the database would run as SQL', async () => {
      const read = listActions({ sort: [{ sort_by: '(SELECT 1)', sort_direction: 1 }] });

      await expect(read).rejects.toThrow(new BadRequestError('Unknown sort field (SELECT 1)'));
    });

    it('should refuse a real column that is not offered', async () => {
      const read = listActions({ filters: [filter('updated_at', RestFilterFieldOperator.LessThan, ['2100-01-01'])] });

      await expect(read).rejects.toThrow(new BadRequestError('Unknown filter field updated_at'));
    });
  });
});
