import { api } from '../shared/api/index.js';
import { extraHeaders } from '../shared/api/http-client.js';

export const axiosInstance = (config, options) => {
  const headers = extraHeaders({ ...config.headers, ...options?.headers });
  return api.request(config.url, {
    method: config.method,
    query: config.params,
    body: config.data,
    signal: options?.signal ?? config.signal,
    ...(Object.keys(headers).length > 0 ? { headers } : {}),
  });
};
