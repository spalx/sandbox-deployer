import redis from '@/common/redis';
import sandboxTicketService from './sandbox-ticket.service';

jest.mock('@/common/redis', () => ({ __esModule: true, default: { set: jest.fn(), getdel: jest.fn() } }));

const ticket = { userId: 'user-1', slug: 'abcd1234', isHttps: true };

describe('SandboxTicketService', () => {
  it('should store who the ticket is for, for 30 seconds, under a key that does not open it', async () => {
    const value = await sandboxTicketService.issue(ticket);

    const [key, stored, ...expiry] = jest.mocked(redis.set).mock.calls[0] as unknown[];
    expect(key).not.toContain(value);
    expect(JSON.parse(String(stored))).toEqual(ticket);
    expect(expiry).toEqual(['EX', 30]);
  });

  it('should take it out in one step', async () => {
    jest.mocked(redis.getdel).mockResolvedValueOnce(JSON.stringify(ticket)).mockResolvedValueOnce(null);

    expect(await sandboxTicketService.take('value')).toEqual(ticket);
    expect(await sandboxTicketService.take('value')).toBeNull();
  });

  it('should be unavailable when Redis is', async () => {
    jest.mocked(redis.set).mockRejectedValueOnce(new Error('down'));
    jest.mocked(redis.getdel).mockRejectedValueOnce(new Error('down'));

    await expect(sandboxTicketService.issue(ticket)).rejects.toMatchObject({ code: 503 });
    await expect(sandboxTicketService.take('value')).rejects.toMatchObject({ code: 503 });
  });
});
