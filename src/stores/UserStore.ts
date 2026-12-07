import { create } from "zustand";

import { identityApi, type UserInfo } from "../api/identity";
import { IdentityService } from "../services/identity-service/IdentityService";

import { OperationResult } from "./interfaces/OperationResult";

type State = {
  loading: boolean;
  isSignedIn: boolean;
  /** True after every user check, success or failure (B3b). The shell renders nothing until then. */
  isInitialized: boolean;
  /** ApplicationUser.Id from GetUserInfo: the key for per-parent localStorage (never the email). */
  userId?: string;
  userName?: string;
  userEmail?: string;
  userRoles?: string[];
};

type Actions = {
  signIn: (userName: string | undefined, email: string | undefined, password: string) => Promise<OperationResult>;
  signUp: (userName: string | undefined, email: string | undefined, password: string) => Promise<OperationResult>;
  signOut: () => Promise<OperationResult>;
  refreshUserInfo: () => Promise<OperationResult>;
  /** Signed out on this device without a SignOut call: the server ended the session itself (account deleted). */
  endSession: () => void;
};

type UserStore = State & Actions;

const initialValues: State = {
  loading: true,
  isInitialized: false,
  isSignedIn: false
};

const signedOut: Partial<State> = {
  isSignedIn: false, userId: undefined, userName: undefined, userEmail: undefined, userRoles: undefined
};

const signedIn = (info: UserInfo): Partial<State> => ({
  isSignedIn: true, userId: info.userId, userName: info.userName, userEmail: info.email, userRoles: info.roles
});

const identityService = new IdentityService();

export const useUserStore = create<UserStore>()(
  (set) => ({
    ...initialValues,
    signIn: async (userName: string | undefined, email: string | undefined, password: string): Promise<OperationResult> => {
      set({ loading: true });
      try {
        await identityService.signIn(userName, email, password);
        const userInfo = await identityApi.getUserInfo();
        set({ ...signedIn(userInfo), isInitialized: true });
      } finally {
        set({ loading: false });
      }
    },
    signUp: async (userName: string | undefined, email: string | undefined, password: string): Promise<OperationResult> => {
      set({ loading: true });
      try {
        await identityService.signUp(userName, email, password);
      } finally {
        set({ loading: false });
      }
    },
    signOut: async (): Promise<OperationResult> => {
      set({ loading: true });
      try {
        await identityService.signOut();
        set({ ...signedOut, isInitialized: true });
      } finally {
        set({ loading: false });
      }
    },
    endSession: () => {
      set({ ...signedOut, loading: false, isInitialized: true });
    },
    refreshUserInfo: async (): Promise<OperationResult> => {
      set({ loading: true });

      try {
        const userInfo = await identityApi.getUserInfo();
        set({ ...signedIn(userInfo), loading: false, isInitialized: true });
      }
      catch (error) {
        set({ ...signedOut, loading: false, isInitialized: true });
      }
    }
  })
);
