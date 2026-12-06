// Identity commands used by new code, typed from the generated schema (plus B2's userId).
import type { UserInfoWithId } from './athletes.types';
import { command } from './client';

export interface UserInfo {
  /** ApplicationUser.Id; keys per-parent localStorage (never the email). Undefined until B2 serves it. */
  userId?: string;
  email?: string;
  userName?: string;
  roles: string[];
}

export const identityApi = {
  /** Rejects (axios error) when signed out: 401. */
  async getUserInfo(): Promise<UserInfo> {
    const info = await command<UserInfoWithId>('identity/getUserInfo', {});
    return {
      userId: info.userId ?? undefined,
      email: info.email ?? undefined,
      userName: info.userName ?? undefined,
      roles: info.roles ?? [],
    };
  },
};
