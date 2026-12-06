import { queryOptions } from '@tanstack/react-query';
import { request } from '../../../shared/api/request';
import type { DrawStatus, Preferences, Recipient } from '../model/types';

function post<T>(path: string, body: unknown, headers?: HeadersInit): Promise<T> {
  return request<T>(path, { method: 'POST', body: JSON.stringify(body), headers });
}

export const drawStatusQuery = () => queryOptions({
  queryKey: ['draw', 'status'],
  queryFn: async ({ signal }) => {
    const status = await request<DrawStatus>('/status', { signal });
    return { ...status, observedAt: performance.now() };
  },
  refetchInterval: (query) => query.state.data?.stage === 'registration' ? 15_000 : false,
});

export function register(body: Preferences & { name: string }, submissionKey: string) {
  return post<{ code: string }>('/register', body, { 'Idempotency-Key': submissionKey });
}

export function readEntry(code: string) {
  return post<Preferences>('/entry/read', { code });
}

export function updateEntry(entry: Preferences & { code: string }) {
  return post<Preferences>('/entry/update', entry);
}

export function checkRecipient(code: string) {
  return post<{ recipient: Recipient | null }>('/result/check', { code });
}

export function getRecipient(code: string) {
  return post<Recipient>('/result', { code });
}
