// The signed-in parent's account (G4-C7): GetAccount, loaded once per parent, and the name after an edit. The
// password, the download and the delete go straight to AccountService; only their results land here.
import { create } from 'zustand';

import { type Account, type AccountError, accountService, toAccountError } from '../services/account-service/AccountService';

export type AccountStatus = 'idle' | 'loading' | 'ready' | 'error';

type State = {
  /** The parent this state belongs to (UserStore.userId); null when nobody is loaded. */
  userId: string | null;
  status: AccountStatus;
  account: Account | null;
  error: AccountError | null;
};

type Actions = {
  /** GetAccount for this parent, unless it is loaded or loading already (another parent: starts over). */
  ensureLoaded: (userId: string) => Promise<void>;
  /** GetAccount again (Try again). */
  reload: () => Promise<void>;
  /** UpdateProfile; the account the server answers replaces the one shown. Rejects with an AccountError. */
  updateProfile: (displayName: string) => Promise<Account>;
  /** Drops everything (signed out, account deleted). Late answers are ignored. */
  reset: () => void;
};

export type AccountStore = State & Actions;

const empty = (): State => ({ userId: null, status: 'idle', account: null, error: null });

// Bumped by reset and by every new load, so an answer for an older request never lands.
let generation = 0;

export const useAccountStore = create<AccountStore>()((set, get) => {
  const load = async (userId: string) => {
    const mine = ++generation;
    set({ userId, status: 'loading', error: null });
    try {
      const account = await accountService.getAccount();
      if (mine === generation) set({ status: 'ready', account, error: null });
    } catch (error) {
      if (mine === generation) set({ status: 'error', error: toAccountError(error) });
    }
  };

  return {
    ...empty(),

    ensureLoaded: (userId) => {
      const { userId: current, status } = get();
      if (current === userId && (status === 'ready' || status === 'loading')) return Promise.resolve();
      if (current !== userId) set({ account: null });
      return load(userId);
    },

    reload: () => {
      const { userId } = get();
      return userId ? load(userId) : Promise.resolve();
    },

    updateProfile: async (displayName) => {
      const mine = generation;
      const account = await accountService.updateProfile(displayName);
      if (mine === generation) set({ account, status: 'ready', error: null });
      return account;
    },

    reset: () => {
      generation++;
      set(empty());
    },
  };
});
