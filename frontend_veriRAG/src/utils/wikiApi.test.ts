import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';

const originalAdapter = axios.defaults.adapter;
const requests: InternalAxiosRequestConfig[] = [];

afterEach(() => {
  axios.defaults.adapter = originalAdapter;
  vi.unstubAllEnvs();
  vi.resetModules();
  requests.length = 0;
});

describe('configured wiki API origin', () => {
  it('uses VITE_WIKI_API without forwarding core API credentials', async () => {
    vi.stubEnv('VITE_WIKI_API', 'https://wiki.example.test/');
    axios.defaults.adapter = async (config) => {
      requests.push(config);
      return {
        data: [],
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    const { wikiApi } = await import('./wikiApi');
    await wikiApi.get('/nodes', { params: { parentId: 'null' } });

    expect(requests).toHaveLength(1);
    expect(requests[0].baseURL).toBe('https://wiki.example.test');
    expect(requests[0].url).toBe('/nodes');
    expect(requests[0].params).toEqual({ parentId: 'null' });
    expect(requests[0].withCredentials).toBe(false);
    expect(AxiosHeaders.from(requests[0].headers).has('Authorization')).toBe(false);
  });
});
