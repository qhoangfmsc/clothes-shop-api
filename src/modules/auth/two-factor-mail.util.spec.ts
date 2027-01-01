import { loginCodeMail } from './two-factor-mail.util';

const expiresAt = new Date('2027-01-01T10:32:00Z');

describe('loginCodeMail', () => {
  it('shows the code and the Vietnam expiry time in both text and HTML', () => {
    const mail = loginCodeMail({ name: 'An', code: '012345', expiresAt });

    for (const body of [mail.text, mail.html]) {
      expect(body).toContain('012345');
      expect(body).toContain('17:32');
    }
    expect(mail.subject).not.toContain('012345');
  });

  it('escapes the Google account name in the HTML', () => {
    const { html } = loginCodeMail({ name: '<a href="x">', code: '1', expiresAt });

    expect(html).toContain('&lt;a href=&quot;x&quot;&gt;');
    expect(html).not.toContain('<a href="x">');
  });

  it('greets without a name when the account has none', () => {
    expect(loginCodeMail({ name: null, code: '1', expiresAt }).text).toMatch(/^Xin chào,/);
  });

  it('is titled "Xác thực OTP", never mentions the admin area, and uses the transparent logo files', () => {
    const mail = loginCodeMail({ name: 'An', code: '012345', expiresAt });

    expect(mail.subject).toBe('Xác thực OTP');
    expect(`${mail.text}${mail.html}`).not.toMatch(/quản trị/i);
    expect(mail.html).toContain('logo_fit.png');
    expect(mail.html).toContain('brand_fit.png');
  });
});
