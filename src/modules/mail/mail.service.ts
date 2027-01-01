import { throwAppError } from '@common/exceptions/app.exception';
import { EMailErrorCode } from '@common/exceptions/error-codes';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const SEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;
const SENDER_NAME = 'DOOVAN';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Adapter: phần còn lại của app chỉ biết `send`; Resend (HTTPS, vì Render free chặn SMTP) nằm trong file này */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly configService: ConfigService) {}

  async send({ to, subject, text, html }: MailMessage): Promise<void> {
    const apiKey = this.configService.get<string>('RESEND_API_KEY', '');
    const from = this.configService.get<string>('SYSTEM_MAIL', '');
    if (!apiKey || !from) this.fail('Mail is not configured');

    try {
      const res = await fetch(SEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: `${SENDER_NAME} <${from}>`, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`Resend answered ${res.status}`);
    } catch (error) {
      this.fail((error as Error).message);
    }
  }

  private fail(reason: string): never {
    this.logger.error(`Cannot send email: ${reason}`);
    return throwAppError(EMailErrorCode.MAIL_SEND_FAILED, undefined, HttpStatus.SERVICE_UNAVAILABLE);
  }
}
