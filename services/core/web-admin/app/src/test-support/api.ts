import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';

export interface ISentRequest {
  method: string;
  url: string;
  params?: unknown;
  body?: unknown;
  authorization?: string;
}

export interface IAnswer {
  status?: number;
  data?: unknown;
}

type Server = (request: ISentRequest) => IAnswer | Promise<IAnswer>;

let server: Server | null = null;
export const sent: ISentRequest[] = [];

export function answerWith(next: Server): void {
  server = next;
  sent.length = 0;
}

// Clients copy the adapter when their module is imported, so this module is imported before any of them.
axios.defaults.adapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
  const request: ISentRequest = {
    method: String(config.method),
    url: String(config.url),
    params: config.params,
    body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    authorization: config.headers.Authorization as string | undefined,
  };
  sent.push(request);
  if (!server) throw new Error(`Network request not mocked: ${request.method} ${request.url}`);

  const { status = 200, data } = await server(request);
  if (status === 0) throw new AxiosError('Network Error', 'ERR_NETWORK', config);

  const response: AxiosResponse = { data, status, statusText: '', headers: {}, config };
  if (status >= 400) throw new AxiosError('Refused', 'ERR_BAD_REQUEST', config, null, response);
  return response;
};
