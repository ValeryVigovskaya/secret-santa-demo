export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers = new Headers(options?.headers);
  if (options?.body) headers.set('Content-Type', 'application/json');

  let response: Response;
  try {
    response = await fetch('/api' + path, { ...options, headers, cache: 'no-store' });
  } catch (error) {
    if (options?.signal?.aborted) throw error;
    throw new Error('Не удалось связаться с сервером. Попробуйте ещё раз.');
  }
  if (response.status === 429) throw new Error('Слишком много попыток. Подождите минуту.');
  if (response.status >= 500) throw new Error('Сервер временно недоступен. Попробуйте ещё раз.');
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.message === 'string' ? body.message : 'Проверьте данные и попробуйте ещё раз.');
  }
  return response.json() as Promise<T>;
}
