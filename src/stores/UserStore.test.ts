import { beforeEach, describe, expect, it, vi } from 'vitest';

import { IdentityService } from '../services/identity-service/IdentityService';
import { httpError, mockCommands } from '../test/apiMock';

import { useUserStore } from './UserStore';

const store = () => useUserStore.getState();
const parent = { userId: 'parent-a', email: 'dana@parker.test', userName: 'dana@parker.test', roles: ['User'] };

beforeEach(() => {
  useUserStore.setState({ loading: true, isInitialized: false, isSignedIn: false, userId: undefined, userEmail: undefined, userName: undefined, userRoles: undefined });
});

describe('UserStore', () => {
  it('sets isInitialized and userId after a successful user check', async () => {
    mockCommands({ 'identity/getUserInfo': () => parent });
    await store().refreshUserInfo();
    expect(store()).toMatchObject({ isInitialized: true, isSignedIn: true, loading: false, userId: 'parent-a', userRoles: ['User'] });
  });

  it('sets isInitialized after a failed user check (signed out)', async () => {
    mockCommands({ 'identity/getUserInfo': () => { throw httpError(401); } });
    await store().refreshUserInfo();
    expect(store()).toMatchObject({ isInitialized: true, isSignedIn: false, loading: false, userId: undefined });
  });

  it('works before GetUserInfo serves userId (B2): userId stays undefined, never the email', async () => {
    mockCommands({ 'identity/getUserInfo': () => ({ email: 'dana@parker.test', userName: 'dana@parker.test', roles: ['User'] }) });
    await store().refreshUserInfo();
    expect(store().isSignedIn).toBe(true);
    expect(store().userId).toBeUndefined();
  });

  it('sign in reads the user info with its id; sign out clears it', async () => {
    vi.spyOn(IdentityService.prototype, 'signIn').mockResolvedValue({ userName: 'dana@parker.test' });
    vi.spyOn(IdentityService.prototype, 'signOut').mockResolvedValue();
    mockCommands({ 'identity/getUserInfo': () => parent });
    await store().signIn(undefined, 'dana@parker.test', 'pw');
    expect(store()).toMatchObject({ isSignedIn: true, isInitialized: true, userId: 'parent-a', loading: false });
    await store().signOut();
    expect(store()).toMatchObject({ isSignedIn: false, userId: undefined, userEmail: undefined, loading: false });
  });

  it('a failed sign in rethrows and stops loading', async () => {
    vi.spyOn(IdentityService.prototype, 'signIn').mockRejectedValue(httpError(401));
    await expect(store().signIn(undefined, 'dana@parker.test', 'wrong')).rejects.toBeTruthy();
    expect(store()).toMatchObject({ isSignedIn: false, loading: false });
  });
});
