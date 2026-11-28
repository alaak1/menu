import { afterEach, describe, expect, it, vi } from 'vitest';
import { onlineManager } from '@tanstack/react-query';
import { queryClient } from '../src/lib/query-client';

afterEach(() => {
  queryClient.unmount();
  queryClient.clear();
  onlineManager.setOnline(true);
  vi.unstubAllGlobals();
});

describe('query startup across runtimes', () => {
  it('mounts and runs queries when native window exists without browser event methods', async () => {
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('navigator', {});

    expect(() => queryClient.mount()).not.toThrow();
    await expect(
      queryClient.fetchQuery({ queryKey: ['native-startup'], queryFn: async () => 'ready' }),
    ).resolves.toBe('ready');
  });

  it('still pauses browser queries offline and resumes them on reconnect', async () => {
    const browserWindow = new EventTarget();
    vi.stubGlobal('window', browserWindow);
    queryClient.mount();

    browserWindow.dispatchEvent(new Event('offline'));
    expect(onlineManager.isOnline()).toBe(false);
    const load = vi.fn(async () => 'reconnected');
    const result = queryClient.fetchQuery({ queryKey: ['web-reconnect'], queryFn: load });
    expect(load).not.toHaveBeenCalled();

    browserWindow.dispatchEvent(new Event('online'));
    await expect(result).resolves.toBe('reconnected');
    expect(load).toHaveBeenCalledOnce();
  });
});
