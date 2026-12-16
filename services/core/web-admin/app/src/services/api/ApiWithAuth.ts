import type { AxiosError, InternalAxiosRequestConfig } from 'axios';

import { useAuthStore } from '@/stores/auth';
import ApiBase from './ApiBase';

type RetryableRequestConfig = InternalAxiosRequestConfig & { retried?: boolean };

class ApiWithAuth extends ApiBase {
  init() {
    this.axiosInstance.interceptors.request.use(async (config) => {
      const authStore = useAuthStore();
      await authStore.refreshing;
      if (authStore.token) config.headers.Authorization = `Bearer ${authStore.token}`;
      return config;
    });

    this.axiosInstance.interceptors.response.use(undefined, async (error: AxiosError) => {
      const request: RetryableRequestConfig | undefined = error.config;
      if (error.response?.status !== 401 || !request || request.retried) throw error;

      const authStore = useAuthStore();
      // Another request may have refreshed the token while this one was on its way.
      const isStale = request.headers.Authorization !== `Bearer ${authStore.token}`;
      if (!(isStale && authStore.token) && (await authStore.refresh()) !== 'refreshed') throw error;

      request.retried = true;
      return this.axiosInstance(request);
    });
  }
}

export default new ApiWithAuth();
