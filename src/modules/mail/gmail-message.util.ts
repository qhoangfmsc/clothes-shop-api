export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ');
const base64 = (value: string) => Buffer.from(value, 'utf8').toString('base64');

/** Thư RFC 2822 thuần văn bản, mã hoá base64url như Gmail API yêu cầu; bỏ xuống dòng trong header để không chèn được header */
export function buildRawMessage(from: string, message: MailMessage): string {
  const mime = [
    `From: ${oneLine(from)}`,
    `To: ${oneLine(message.to)}`,
    `Subject: =?UTF-8?B?${base64(oneLine(message.subject))}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64(message.text),
  ].join('\r\n');
  return Buffer.from(mime, 'utf8').toString('base64url');
}
