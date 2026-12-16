import axios from 'axios';
import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';

export default abstract class ApiBase {
  protected axiosInstance: AxiosInstance;

  constructor(options: AxiosRequestConfig = {}) {
    this.axiosInstance = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL, ...options });
    this.init();
  }

  init(): void {
    // Subclasses can override this for custom setup
  }

  get<T>(resource: string, options: AxiosRequestConfig = {}): Promise<AxiosResponse<T>> {
    return this.axiosInstance.get<T>(resource, options);
  }

  post<T>(resource: string, data?: unknown, options: AxiosRequestConfig = {}): Promise<AxiosResponse<T>> {
    return this.axiosInstance.post<T>(resource, data, options);
  }

  put<T>(resource: string, data: unknown, options: AxiosRequestConfig = {}): Promise<AxiosResponse<T>> {
    return this.axiosInstance.put<T>(resource, data, options);
  }

  delete<T>(resource: string, options: AxiosRequestConfig = {}): Promise<AxiosResponse<T>> {
    return this.axiosInstance.delete<T>(resource, options);
  }
}
