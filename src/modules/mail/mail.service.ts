import { throwAppError } from '@common/exceptions/app.exception';
import { EMailErrorCode } from '@common/exceptions/error-codes';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { buildRawMessage, type MailMessage } from './gmail-message.util';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';
const TIMEOUT_MS = 10_000;

/** Adapter: phần còn lại của app chỉ biết `send`; Gmail API (HTTPS, vì Render free chặn SMTP) nằm trong file này */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  async send(message: MailMessage): Promise<void> {
    const [clientId, clientSecret, refreshToken, sender] = [
      'GMAIL_CLIENT_ID',
      'GMAIL_CLIENT_SECRET',
      'GMAIL_REFRESH_TOKEN',
      'GMAIL_SENDER',
    ].map((key) => this.configService.get<string>(key, ''));
    if (!clientId || !clientSecret || !refreshToken || !sender) this.fail('Gmail is not configured');

    try {
      const token = await this.post(TOKEN_URL, {
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
        }),
      });
      const { access_token: accessToken } = (await token.json()) as { access_token?: string };
      await this.post(SEND_URL, {
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: buildRawMessage(sender, message) }),
      });
    } catch (error) {
      this.fail((error as Error).message);
    }
  }

  private async post(url: string, init: RequestInit): Promise<Response> {
    const res = await fetch(url, { ...init, method: 'POST', signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
    return res;
  }

  private fail(reason: string): never {
    this.logger.error(`Cannot send email: ${reason}`);
    return throwAppError(EMailErrorCode.MAIL_SEND_FAILED, undefined, HttpStatus.SERVICE_UNAVAILABLE);
  }
}
