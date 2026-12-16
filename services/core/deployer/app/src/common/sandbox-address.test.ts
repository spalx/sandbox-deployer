import { sandboxHost, sandboxName, sandboxUrl } from './sandbox-address';

jest.mock('@/config/sandbox.config', () => ({
  __esModule: true,
  default: { domain: 'sandboxes.example.com', url_scheme: 'https', url_port: null },
}));

describe('sandbox address', () => {
  it('should name everything of a sandbox after its slug, short enough for a network interface', () => {
    expect(sandboxName('abcd1234')).toBe('sbx-abcd1234');
    expect(sandboxName('abcd1234').length).toBeLessThanOrEqual(15);
  });

  it('should put the sandbox one level below the domain', () => {
    expect(sandboxHost('abcd1234')).toBe('sbx-abcd1234.sandboxes.example.com');
    expect(sandboxUrl('abcd1234')).toBe('https://sbx-abcd1234.sandboxes.example.com');
  });

  it('should add a port when one is set', async () => {
    const config = (await import('@/config/sandbox.config')).default as unknown as { url_port: number | null };
    config.url_port = 8443;

    expect(sandboxUrl('abcd1234')).toBe('https://sbx-abcd1234.sandboxes.example.com:8443');
  });
});
