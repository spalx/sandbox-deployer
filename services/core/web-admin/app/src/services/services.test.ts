import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';

import { answerWith, sent } from '@/test-support/api';
import { aSandbox } from '@/test-support/sandbox';
import authService from './Auth';
import sandboxesService from './Sandboxes';
import usersService from './Users';

beforeEach(() => setActivePinia(createPinia()));

describe('requests', () => {
  it.each([
    [() => authService.requestCode('a@b.test'), 'post', '/auth/authenticate', { identity: 'a@b.test' }],
    [
      () => authService.verifyCode({ challenge_id: 'c', mfa_code: '1' }),
      'post',
      '/auth/token',
      { challenge_id: 'c', mfa_code: '1' },
    ],
    [() => authService.refresh(), 'post', '/auth/refresh', undefined],
    [() => authService.signOut(), 'delete', '/auth/token', undefined],
    [() => authService.getMe(), 'get', '/me', undefined],
    [() => sandboxesService.getSandbox('a/b'), 'get', '/sandboxes/a%2Fb', undefined],
    [() => sandboxesService.createSandbox({ branch: 'main' }), 'post', '/sandboxes', { branch: 'main' }],
    [() => sandboxesService.updateSandbox('1', true), 'put', '/sandboxes/1', { is_public: true }],
    [
      () => sandboxesService.deploySandbox('1', { branch: 'x', data_sets: [] }),
      'post',
      '/sandboxes/1/deployments',
      { branch: 'x', data_sets: [] },
    ],
    [() => sandboxesService.deploySandbox('1'), 'post', '/sandboxes/1/deployments', {}],
    [() => sandboxesService.destroySandbox('1'), 'delete', '/sandboxes/1', undefined],
    [() => sandboxesService.createTicket('1'), 'post', '/sandboxes/1/tickets', undefined],
    [() => sandboxesService.getBranches(), 'get', '/branches', undefined],
    [() => sandboxesService.getCapacity(), 'get', '/capacity', undefined],
    [
      () => usersService.createUser({ name: 'A', email: 'a@b.test', is_admin: false }),
      'post',
      '/users',
      { name: 'A', email: 'a@b.test', is_admin: false },
    ],
    [() => usersService.deleteUser('1'), 'delete', '/users/1', undefined],
  ])('%s', async (call, method, url, body) => {
    answerWith(() => ({ data: 'answer' }));

    const result = await call();

    expect(result).toMatchObject({ success: true, data: 'answer' });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ method, url });
    expect(sent[0].body).toEqual(body);
  });

  it('asks for the log after a sequence', async () => {
    answerWith(() => ({ data: { deployment_id: 'd', parts: [] } }));

    await sandboxesService.getLog('1', 7);

    expect(sent[0]).toMatchObject({ url: '/sandboxes/1/log', params: { after: 7 } });
  });

  it('unwraps lists, and gives an empty one with the reason after a failure', async () => {
    answerWith(() => ({ data: { results: [aSandbox()] } }));
    expect((await sandboxesService.getSandboxes()).data).toHaveLength(1);
    expect((await usersService.getUsers()).data).toHaveLength(1);
    answerWith(() => ({ data: { data_sets: [{ name: 'a', title: 'A', description: 'a', requires: [] }] } }));
    expect((await sandboxesService.getDataSets()).data).toHaveLength(1);

    answerWith(() => ({ status: 403, data: { message: 'Not allowed' } }));
    expect(await sandboxesService.getSandboxes()).toMatchObject({ success: false, data: [], status: 403 });
    expect(await sandboxesService.getDataSets()).toMatchObject({ success: false, data: [], status: 403 });
    expect(await usersService.getUsers()).toMatchObject({ success: false, data: [], message: 'Not allowed' });
  });

  it('takes turns with other tabs to refresh, where the browser offers locks', async () => {
    const names: string[] = [];
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: (name: string, run: () => Promise<unknown>) => {
          names.push(name);
          return run();
        },
      },
    });
    answerWith(() => ({ data: { access_token: 't' } }));

    expect(await authService.refresh()).toMatchObject({ success: true });
    expect(names).toEqual(['session-refresh']);
    Reflect.deleteProperty(navigator, 'locks');
  });
});
