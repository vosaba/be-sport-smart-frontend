// Identity commands used by new code, typed from the generated schema.
import { command } from './client';
import type { UserInfoDto } from './types';

export interface UserInfo {
  /** ApplicationUser.Id; keys per-parent localStorage (never the email). */
  userId?: string;
  email?: string;
  userName?: string;
  roles: string[];
}

export const identityApi = {
  /** Rejects (axios error) when signed out: 401. */
  async getUserInfo(): Promise<UserInfo> {
    const info = await command<UserInfoDto>('identity/getUserInfo', {});
    return {
      userId: info.userId ?? undefined,
      email: info.email ?? undefined,
      userName: info.userName ?? undefined,
      roles: info.roles ?? [],
    };
  },
};
