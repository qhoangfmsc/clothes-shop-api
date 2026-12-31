import { AppException, throwAppError } from '@common/exceptions/app.exception';
import { EAuthErrorCode } from '@common/exceptions/error-codes';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';

function unauthorized(code: EAuthErrorCode, message?: string): never {
  return throwAppError(code, message, HttpStatus.UNAUTHORIZED);
}

export interface GoogleUserPayload {
  email: string;
  name: string;
  picture: string;
  sub: string; // Google user ID
}

@Injectable()
export class GoogleAuthService {
  private client: OAuth2Client;
  private clientId: string;
  private clientSecret: string;

  constructor(private readonly configService: ConfigService) {
    this.clientId = this.configService.get<string>('GOOGLE_CLIENT_ID', '');
    this.clientSecret = this.configService.get<string>('GOOGLE_CLIENT_SECRET', '');
    this.client = new OAuth2Client(this.clientId, this.clientSecret);
  }

  /** Tự nhận loại credential: authorization code, ID token (JWT 3 phần) hoặc access token */
  async resolve(credential: string): Promise<GoogleUserPayload> {
    const isJwt = credential.split('.').length === 3;
    const isAuthCode = credential.startsWith('4/') || (credential.length < 200 && !isJwt);

    if (isAuthCode) return this.exchangeAuthCode(credential);
    return isJwt ? this.verifyIdToken(credential) : this.verifyAccessToken(credential);
  }

  /**
   * Verify Google idToken and extract user payload.
   */
  async verifyIdToken(idToken: string): Promise<GoogleUserPayload> {
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.clientId,
      });

      const payload = ticket.getPayload();
      if (!payload?.email) {
        unauthorized(EAuthErrorCode.AUTH_GOOGLE_TOKEN_INVALID, 'Invalid Google token: missing email');
      }

      return {
        email: payload.email,
        name: payload.name || '',
        picture: payload.picture || '',
        sub: payload.sub,
      };
    } catch (error) {
      if (error instanceof AppException) throw error;
      unauthorized(EAuthErrorCode.AUTH_GOOGLE_TOKEN_INVALID);
    }
  }

  /**
   * Exchange authorization code for tokens, then extract user info.
   * Used when FE sends auth_code from @react-oauth/google.
   */
  async exchangeAuthCode(code: string): Promise<GoogleUserPayload> {
    try {
      const { tokens } = await this.client.getToken({
        code,
        redirect_uri: 'postmessage', // Required for @react-oauth/google popup flow
      });

      if (tokens.id_token) {
        // Verify the id_token from the exchange
        return this.verifyIdToken(tokens.id_token);
      }

      // Fallback: use access_token to fetch userinfo
      if (tokens.access_token) {
        return this.fetchUserInfo(tokens.access_token);
      }

      unauthorized(EAuthErrorCode.AUTH_GOOGLE_EXCHANGE_FAILED, 'No token received from Google');
    } catch (error) {
      if (error instanceof AppException) throw error;
      unauthorized(EAuthErrorCode.AUTH_GOOGLE_EXCHANGE_FAILED);
    }
  }

  /** Access token từ client phải được cấp cho GOOGLE_CLIENT_ID của app này, nếu không token app khác đăng nhập thay được */
  async verifyAccessToken(accessToken: string): Promise<GoogleUserPayload> {
    let audience: string;
    try {
      ({ aud: audience } = await this.client.getTokenInfo(accessToken));
    } catch {
      unauthorized(EAuthErrorCode.AUTH_GOOGLE_VERIFY_FAILED);
    }
    if (!this.clientId || audience !== this.clientId) {
      unauthorized(EAuthErrorCode.AUTH_GOOGLE_TOKEN_INVALID, 'Google access token was not issued for this app');
    }
    return this.fetchUserInfo(accessToken);
  }

  /**
   * Fetch user info using access_token from Google's userinfo endpoint.
   */
  async fetchUserInfo(accessToken: string): Promise<GoogleUserPayload> {
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!res.ok) {
        unauthorized(EAuthErrorCode.AUTH_GOOGLE_VERIFY_FAILED, 'Failed to fetch Google user info');
      }

      const data = await res.json();
      if (!data.email) {
        unauthorized(EAuthErrorCode.AUTH_GOOGLE_TOKEN_INVALID, 'Google user info missing email');
      }

      return {
        email: data.email,
        name: data.name || '',
        picture: data.picture || '',
        sub: data.sub,
      };
    } catch (error) {
      if (error instanceof AppException) throw error;
      unauthorized(EAuthErrorCode.AUTH_GOOGLE_VERIFY_FAILED);
    }
  }
}
