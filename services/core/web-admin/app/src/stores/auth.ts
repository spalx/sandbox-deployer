import { defineStore } from 'pinia';

import authService from '@/services/Auth';
import type Result from '@/common/Result';
import type { IVerifyCode } from '@/types/auth';
import type { IUser } from '@/types/user';

// A limit or a fault of the server says nothing about the session.
function isServerFault(status: number | undefined): boolean {
  return status === undefined || status === 429 || status >= 500;
}

export type RefreshOutcome = 'refreshed' | 'rejected' | 'unreachable';

interface AuthState {
  // In memory only: a script that reads the browser's storage finds no session.
  token: string | null;
  user: IUser | null;
  restored: boolean;
  expired: boolean;
  unreachable: boolean;
  refreshing: Promise<RefreshOutcome> | null;
}

export const useAuthStore = defineStore('auth', {
  state: (): AuthState => ({
    token: null,
    user: null,
    restored: false,
    expired: false,
    unreachable: false,
    refreshing: null,
  }),

  getters: {
    isSignedIn: (state) => state.token !== null && state.user !== null,
    isAdmin: (state) => state.user?.is_admin ?? false,
  },

  actions: {
    // Signs the user in again from the refresh cookie. Asks once per page load.
    async restore(): Promise<void> {
      if (this.restored) return;

      const outcome = await this.refresh();
      const me = outcome === 'refreshed' ? await this.loadUser() : null;
      this.unreachable = outcome === 'unreachable' || (me?.success === false && isServerFault(me.status));
      this.restored = !this.unreachable;
      this.expired = false;
    },

    async signIn(payload: IVerifyCode): Promise<Result<unknown>> {
      const result = await authService.verifyCode(payload);
      if (!result.success) return result;

      this.token = result.data.access_token;
      this.expired = false;
      return this.loadUser();
    },

    async loadUser(): Promise<Result<IUser>> {
      const me = await authService.getMe();
      if (me.success) {
        this.user = me.data;
      } else {
        this.token = null;
      }
      return me;
    },

    // Requests that find their token expired at the same time share one refresh.
    refresh(): Promise<RefreshOutcome> {
      this.refreshing ??= this.requestToken().finally(() => {
        this.refreshing = null;
      });
      return this.refreshing;
    },

    async requestToken(): Promise<RefreshOutcome> {
      const { success, data, status } = await authService.refresh();
      if (success) {
        this.token = data.access_token;
        return 'refreshed';
      }
      if (isServerFault(status)) return 'unreachable';

      this.token = null;
      this.user = null;
      this.expired = true;
      return 'rejected';
    },

    async signOut(): Promise<Result<null>> {
      const result = await authService.signOut();
      if (result.success || result.status === 401) {
        this.token = null;
        this.user = null;
      }
      return result;
    },
  },
});
