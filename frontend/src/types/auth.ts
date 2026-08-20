/** Response of POST /auth/register | /auth/login | /auth/refresh. */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
}

/** Body of POST /auth/login. */
export interface Credentials {
  /**
   * E-posta ya da kullanıcı adı — backend `LoginDto.emailOrUsername` alanı ikisini de kabul eder.
   */
  emailOrUsername: string;
  password: string;
}

/** Body of POST /auth/register. */
export interface RegisterPayload {
  email: string;
  username: string;
  displayName: string;
  password: string;
  city?: string;
}

/** Body of POST /auth/refresh and /auth/logout. */
export interface RefreshTokenPayload {
  refreshToken: string;
}
