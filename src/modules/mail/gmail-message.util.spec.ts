import { buildRawMessage } from './gmail-message.util';

const decode = (raw: string) => Buffer.from(raw, 'base64url').toString('utf8');

describe('buildRawMessage', () => {
  it('encodes a UTF-8 subject and body and addresses the recipient', () => {
    const mime = decode(buildRawMessage('shop@example.com', { to: 'a@b.com', subject: 'Mã đăng nhập', text: 'Mã: 123456' }));
    const [headers, body] = mime.split('\r\n\r\n');

    expect(headers).toContain('From: shop@example.com');
    expect(headers).toContain('To: a@b.com');
    expect(headers).toContain(`Subject: =?UTF-8?B?${Buffer.from('Mã đăng nhập').toString('base64')}?=`);
    expect(Buffer.from(body, 'base64').toString('utf8')).toBe('Mã: 123456');
  });

  it('does not let a line break inject a header', () => {
    const mime = decode(buildRawMessage('shop@example.com', { to: 'a@b.com\r\nBcc: evil@x.com', subject: 's', text: 't' }));

    expect(mime.split('\r\n')).not.toContain('Bcc: evil@x.com');
  });
});
