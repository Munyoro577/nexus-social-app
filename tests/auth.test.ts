import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSession, getStoredAuth, clearAuth, storeAuth } from '@/lib/auth';

describe('auth session', () => {
  afterEach(() => {
    clearAuth();
    vi.restoreAllMocks();
  });

  it('creates an email session with a bounded expiration', () => {
    const now = Date.now();
    const user = createSession('email', 'Test User', 'test@example.com', 'T');
    expect(user.provider).toBe('email');
    expect(user.verified).toBe(false);
    expect(user.expiresAt).toBeGreaterThan(now);
  });

  it('does not read auth state outside a browser', () => {
    expect(getStoredAuth()).toBeNull();
  });

  it('can clear a stored session', () => {
    const user = createSession('email', 'Test User', 'test@example.com', 'T');
    storeAuth(user);
    clearAuth();
    expect(getStoredAuth()).toBeNull();
  });
});
