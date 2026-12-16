import { defineStore } from 'pinia';

import sandboxesService from '@/services/Sandboxes';
import { isInProgress } from '@/common/sandbox';
import type Result from '@/common/Result';
import type { ICreateSandbox, IDeploySandbox, ISandbox } from '@/types/sandbox';

interface SandboxesState {
  byId: Record<string, ISandbox>;
  // When each running deployment started, as far as this page has seen.
  startedAt: Record<string, string>;
  loaded: boolean;
  error: string;
}

// What live updates did since the last list was asked for: they are newer than an answer that was on its way.
const changed = new Set<string>();
const removed = new Set<string>();

function newestFirst(a: ISandbox, b: ISandbox): number {
  return Date.parse(b.created_at) - Date.parse(a.created_at);
}

export const useSandboxesStore = defineStore('sandboxes', {
  state: (): SandboxesState => ({ byId: {}, startedAt: {}, loaded: false, error: '' }),

  getters: {
    own: (state) =>
      Object.values(state.byId)
        .filter(({ is_owner }) => is_owner)
        .sort(newestFirst),
    shared: (state) =>
      Object.values(state.byId)
        .filter(({ is_owner }) => !is_owner)
        .sort(newestFirst),
  },

  actions: {
    async fetch(): Promise<void> {
      changed.clear();
      removed.clear();

      const result = await sandboxesService.getSandboxes();
      this.error = result.message;
      if (!result.success) return;

      const listed = new Set(result.data.map(({ id }) => id));
      Object.keys(this.byId)
        .filter((id) => !listed.has(id) && !changed.has(id))
        .forEach((id) => this.drop(id));
      result.data.filter(({ id }) => !removed.has(id)).forEach((sandbox) => this.put(sandbox));
      this.loaded = true;
    },

    async fetchOne(id: string): Promise<Result<ISandbox>> {
      removed.delete(id);
      const result = await sandboxesService.getSandbox(id);
      if (result.status === 404) this.drop(id);
      return this.keep(result);
    },

    async create(sandbox: ICreateSandbox): Promise<Result<ISandbox>> {
      return this.keep(await sandboxesService.createSandbox(sandbox));
    },

    async deploy(id: string, deployment: IDeploySandbox): Promise<Result<ISandbox>> {
      return this.keep(await sandboxesService.deploySandbox(id, deployment));
    },

    async setPublic(id: string, isPublic: boolean): Promise<Result<ISandbox>> {
      return this.keep(await sandboxesService.updateSandbox(id, isPublic));
    },

    async destroy(id: string): Promise<Result<ISandbox>> {
      return this.keep(await sandboxesService.destroySandbox(id));
    },

    keep(result: Result<ISandbox>): Result<ISandbox> {
      if (result.success && !removed.has(result.data.id)) this.put(result.data);
      return result;
    },

    applyChange(sandbox: ISandbox): void {
      changed.add(sandbox.id);
      removed.delete(sandbox.id);
      this.put(sandbox);
    },

    applyRemoval(id: string): void {
      removed.add(id);
      changed.delete(id);
      this.drop(id);
    },

    put(sandbox: ISandbox): void {
      const known = this.byId[sandbox.id];
      if (known && Date.parse(known.updated_at) > Date.parse(sandbox.updated_at)) return;

      if (!isInProgress(sandbox.status)) {
        this.forgetStart(sandbox.id);
      } else if (!known || !isInProgress(known.status)) {
        this.startedAt[sandbox.id] = sandbox.updated_at;
      }
      this.byId[sandbox.id] = sandbox;
    },

    drop(id: string): void {
      this.forgetStart(id);
      const { [id]: _dropped, ...rest } = this.byId;
      this.byId = rest;
    },

    forgetStart(id: string): void {
      const { [id]: _ended, ...rest } = this.startedAt;
      this.startedAt = rest;
    },
  },
});
