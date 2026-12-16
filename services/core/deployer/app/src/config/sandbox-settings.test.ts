import { loadSandboxSettings } from './sandbox-settings';

const ENV = {
  SANDBOX_REPO_URL: 'https://git.example.com/team/shop.git',
  SANDBOX_RECIPE_DIR: '/srv/recipe',
  SANDBOX_DOMAIN: 'sandboxes.example.com',
  SANDBOX_URL_SCHEME: 'https',
  SANDBOX_MAX_COUNT: '3',
  SANDBOX_CPUS: '1.5',
  SANDBOX_MEMORY_MB: '4096',
  SANDBOX_DISK_GB: '20',
  SANDBOX_CPU_OVERCOMMIT: '2',
  SANDBOX_RESERVED_CPUS: '0',
  SANDBOX_RESERVED_MEMORY_MB: '2048',
  SANDBOX_RESERVED_DISK_GB: '10',
  SANDBOX_DEPLOY_TIMEOUT_MINUTES: '60',
  SANDBOX_CONTAINER_RUNTIME: 'sysbox-runc',
  SANDBOX_IMAGE: 'registry.example.com:5000/sandbox:1.0',
  SANDBOX_PROXY_CONTAINER_LABEL: 'role=proxy',
};
const SSH_URLS = ['git@git.example.com:team/shop.git', 'ssh://git@git.example.com:2222/team/shop.git'];

describe('loadSandboxSettings', () => {
  it('should read every setting, with the optional ones left out', () => {
    expect(loadSandboxSettings(ENV)).toEqual({
      repository_url: 'https://git.example.com/team/shop.git',
      repository_credential: null,
      recipe_dir: '/srv/recipe',
      data_dir: null,
      domain: 'sandboxes.example.com',
      url_scheme: 'https',
      url_port: null,
      max_count: 3,
      cpus: 1.5,
      memory_mb: 4096,
      disk_gb: 20,
      cpu_overcommit: 2,
      reserved_cpus: 0,
      reserved_memory_mb: 2048,
      reserved_disk_gb: 10,
      deploy_timeout_minutes: 60,
      deploy_concurrency: 1,
      container_runtime: 'sysbox-runc',
      allow_privileged: false,
      image: 'registry.example.com:5000/sandbox:1.0',
      proxy_container_label: 'role=proxy',
    });
  });

  it('should read the optional settings', () => {
    const optional = { SANDBOX_URL_PORT: '8443', SANDBOX_DEPLOY_CONCURRENCY: '2', SANDBOX_DATA_DIR: '/srv/data-sets' };
    const settings = loadSandboxSettings({ ...ENV, ...optional });

    expect(settings).toMatchObject({ url_port: 8443, deploy_concurrency: 2, data_dir: '/srv/data-sets' });
  });

  it('should take an empty SANDBOX_DATA_DIR as no data sets', () => {
    expect(loadSandboxSettings({ ...ENV, SANDBOX_DATA_DIR: '' }).data_dir).toBeNull();
  });

  it.each(Object.keys(ENV))('should name %s when it is missing or blank', (name) => {
    expect(() => loadSandboxSettings({ ...ENV, [name]: undefined })).toThrow(`${name} is not set`);
    expect(() => loadSandboxSettings({ ...ENV, [name]: '  ' })).toThrow(`${name} is not set`);
  });

  it('should name every problem at once', () => {
    expect(() => loadSandboxSettings({ ...ENV, SANDBOX_REPO_URL: '', SANDBOX_RECIPE_DIR: '' })).toThrow(
      'The settings are not valid: SANDBOX_REPO_URL is not set; SANDBOX_RECIPE_DIR is not set'
    );
  });

  it.each([
    ['SANDBOX_MAX_COUNT', 'three', 'must be a number'],
    ['SANDBOX_MAX_COUNT', '1.5', 'must be a whole number'],
    ['SANDBOX_MAX_COUNT', '0', 'must be more than 0'],
    ['SANDBOX_CPU_OVERCOMMIT', '0.5', 'must be 1 or more'],
    ['SANDBOX_RESERVED_CPUS', '-1', 'must be 0 or more'],
    ['SANDBOX_RECIPE_DIR', 'recipe', 'must be an absolute path'],
    ['SANDBOX_RECIPE_DIR', '/srv/a,readonly=false', 'must not contain a comma'],
    ['SANDBOX_DATA_DIR', 'data-sets', 'must be an absolute path'],
    ['SANDBOX_DATA_DIR', '/srv/a,readonly=false', 'must not contain a comma'],
    ['SANDBOX_DOMAIN', 'https://example.com', 'is not a domain name'],
    ['SANDBOX_URL_SCHEME', 'ftp', 'must be http or https'],
    ['SANDBOX_URL_PORT', '70000', 'is not a port'],
    ['SANDBOX_IMAGE', '--privileged', 'is not an image name'],
    ['SANDBOX_REPO_URL', '--upload-pack=touch /tmp/x', 'is not a repository address'],
    ['SANDBOX_REPO_URL', 'https://secret@git.example.com/shop.git', 'must not hold a credential'],
    ['SANDBOX_REPO_URL', 'ssh://git:secret@git.example.com/shop.git', 'must not hold a credential'],
  ])('should refuse %s set to %s', (name, value, problem) => {
    expect(() => loadSandboxSettings({ ...ENV, [name]: value })).toThrow(`${name} ${problem}`);
  });

  it('should never repeat a credential found in the address', () => {
    expect(() => loadSandboxSettings({ ...ENV, SANDBOX_REPO_URL: 'https://secret@git.example.com/shop.git' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('secret') })
    );
  });

  describe('repository credential', () => {
    it.each(SSH_URLS)('should take a key for the SSH address %s', (url) => {
      const settings = loadSandboxSettings({ ...ENV, SANDBOX_REPO_URL: url, SANDBOX_REPO_KEY_FILE: '/srv/key' });

      expect(settings.repository_credential).toBe('ssh_key');
    });

    it('should take a token for an https address', () => {
      expect(loadSandboxSettings({ ...ENV, SANDBOX_REPO_TOKEN_FILE: '/srv/token' }).repository_credential).toBe(
        'token'
      );
    });

    it('should refuse a key for an https address', () => {
      expect(() => loadSandboxSettings({ ...ENV, SANDBOX_REPO_KEY_FILE: '/srv/key' })).toThrow(
        'SANDBOX_REPO_URL must be an SSH address when SANDBOX_REPO_KEY_FILE is set'
      );
    });

    it.each([...SSH_URLS, 'http://git.example.com/shop.git'])('should refuse a token for %s', (url) => {
      expect(() =>
        loadSandboxSettings({ ...ENV, SANDBOX_REPO_URL: url, SANDBOX_REPO_TOKEN_FILE: '/srv/token' })
      ).toThrow('SANDBOX_REPO_URL must be an https address when SANDBOX_REPO_TOKEN_FILE is set');
    });

    it('should refuse both at once', () => {
      expect(() =>
        loadSandboxSettings({ ...ENV, SANDBOX_REPO_KEY_FILE: '/srv/key', SANDBOX_REPO_TOKEN_FILE: '/srv/token' })
      ).toThrow('SANDBOX_REPO_TOKEN_FILE must not be set together with SANDBOX_REPO_KEY_FILE');
    });
  });

  describe('container runtime', () => {
    it('should refuse a runtime that needs privileges', () => {
      expect(() => loadSandboxSettings({ ...ENV, SANDBOX_CONTAINER_RUNTIME: 'runc' })).toThrow(
        'SANDBOX_CONTAINER_RUNTIME must be sysbox-runc'
      );
      expect(() =>
        loadSandboxSettings({ ...ENV, SANDBOX_CONTAINER_RUNTIME: 'runc', SANDBOX_ALLOW_PRIVILEGED: '0' })
      ).toThrow('SANDBOX_ALLOW_PRIVILEGED=1');
    });

    it('should take it when privileged sandboxes are allowed', () => {
      const env = { ...ENV, SANDBOX_CONTAINER_RUNTIME: 'runc', SANDBOX_ALLOW_PRIVILEGED: '1' };

      expect(loadSandboxSettings(env)).toMatchObject({ container_runtime: 'runc', allow_privileged: true });
    });
  });
});
