/** Giả Resend ở biên (`fetch`): gom thư đã gửi để test đọc mã. `restore` bằng `jest.restoreAllMocks()` + `clear()` */
export function fakeMail() {
  const sent: { to: string; text: string }[] = [];
  const keys = ['RESEND_API_KEY', 'SYSTEM_MAIL'];
  for (const key of keys) process.env[key] = `flow-${key.toLowerCase()}`;
  const state = { down: false };

  const spy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
    if (state.down) return new Response('unavailable', { status: 500 });
    const { to, text } = JSON.parse(String(init?.body)) as { to: string[]; text: string };
    sent.push({ to: to[0], text });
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
