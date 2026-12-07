import type { RequestPasswordResetRequest, ResetPasswordRequest } from "../../api/types";
import config from "../../config";
import { RestServiceBase } from "../RestService";

import { UserInfo } from "./interfaces";

export class IdentityService extends RestServiceBase {
  private baseUrl: string;

  public constructor() {
    super(config.backend.baseUrl, 'identity');
    this.baseUrl = config.backend.baseUrl;
  }

  public async signIn(userName: string | undefined, email: string | undefined, password: string): Promise<{ userName: string}> {
    return await this.post('signIn',
    {
      userName,
      email,
      password
    });
  }

  public async signUp(userName: string | undefined, email: string | undefined, password: string): Promise<void> {
    await this.post('signUp',
    {
      userName,
      email,
      password
    });
  }

  public async signOut(): Promise<void> {
    await this.post('signOut');
  }

  public async getUserInfo(): Promise<UserInfo> {
    return await this.post<UserInfo>('getUserInfo');
  }

  /** "Forgot password" (G6-C1): 204 whether or not the address has an account. */
  public async requestPasswordReset(email: string): Promise<void> {
    await this.post('requestPasswordReset', { email } satisfies RequestPasswordResetRequest);
  }

  /** The new password from a reset link: 204, or 400 ResetLinkInvalid / InvalidRequest. */
  public async resetPassword(userId: string, token: string, newPassword: string): Promise<void> {
    await this.post('resetPassword', { userId, token, newPassword } satisfies ResetPasswordRequest);
  }

  public getOAuthUrl(provider: string): string {
    return `${this.baseUrl}identity/signInOAuth?provider=${provider}`;
  }
}