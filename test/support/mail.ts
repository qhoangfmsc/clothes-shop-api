/** Giả Gmail ở biên (`fetch`): gom thư đã gửi để test đọc mã. `restore` bằng `jest.restoreAllMocks()` + `clear()` */
export function fakeGmail() {
  const sent: { to: string; text: string }[] = [];
  const keys = ['GMAIL_CLIENT_ID', 'GMAIL_CLIENT_SECRET', 'GMAIL_REFRESH_TOKEN', 'GMAIL_SENDER'];
  for (const key of keys) process.env[key] = `flow-${key.toLowerCase()}`;
  const state = { down: false };

  const spy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
    if (state.down) return new Response('unavailable', { status: 500 });
    if (String(url).includes('oauth2.googleapis.com')) return new Response(JSON.stringify({ access_token: 'flow-token' }));
    const mime = Buffer.from(JSON.parse(String(init?.body)).raw, 'base64url').toString('utf8');
    const [headers, body] = mime.split('\r\n\r\n');
    sent.push({ to: /^To: (.*)$/m.exec(headers)?.[1].trim() ?? '', text: Buffer.from(body, 'base64').toString('utf8') });
    return new Response(JSON.stringify({ id: 'sent' }));
  });

  return {
    sent,
    state,
    spy,
    lastCode: () => /\d{6}/.exec(sent[sent.length - 1]?.text ?? '')?.[0] as string,
    clear: () => {
      for (const key of keys) process.env[key] = '';
    },
  };
}
