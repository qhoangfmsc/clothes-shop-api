import { OAuth2Client } from 'google-auth-library';
import { type Builders, createBuilders, createTestApp, fakeMail, type TestApp, truncateAll } from '../../support';

/** Đăng nhập 2 bước của admin (spec auth/0005). Google và dịch vụ mail được giả ở biên. */
describe('Flow: admin two-factor login', () => {
  let t: TestApp;
  let b: Builders;
  let mail: ReturnType<typeof fakeMail>;
  let admin: Awaited<ReturnType<Builders['admin']>>;

  beforeAll(async () => {
    t = await createTestApp();
    b = createBuilders(t.dataSource);
  });
  beforeEach(async () => {
    admin = await b.admin({ email: 'boss@flow.test' });
    jest
      .spyOn(OAuth2Client.prototype, 'verifyIdToken')
      .mockResolvedValue({ getPayload: () => ({ email: admin.email, name: 'Boss', sub: 'g-boss' }) } as never);
    mail = fakeMail();
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    mail.clear();
    await truncateAll(t.dataSource);
  });
  afterAll(() => t.close());

  const login = () => t.api.post('/api/auth/google').send({ idToken: 'a.b.c' });
  const verify = (challengeId: string, code: string) => t.api.post('/api/auth/2fa/verify').send({ challengeId, code });
  const resend = (challengeId: string) => t.api.post('/api/auth/2fa/resend').send({ challengeId });
  const outcome = (res: { status: number; body: { errorCode?: number } }) => [res.status, res.body.errorCode];
  const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');
  const sql = <R = Record<string, unknown>>(query: string, params: unknown[] = []) => t.dataSource.query(query, params) as Promise<R[]>;
  const actions = async () => (await sql<{ action: string }>('SELECT action FROM audit_logs ORDER BY created_at')).map((r) => r.action);
  const start = async () => (await login().expect(201)).body.challengeId as string;
  const rewind = (column: 'last_sent_at' | 'created_at' | 'expires_at', interval: string) =>
    sql(`UPDATE admin_login_challenges SET ${column} = ${column} - interval '${interval}'`);

  it('asks for the emailed code on every login and only then issues tokens that open admin routes', async () => {
    const res = await login().expect(201);

    expect(res.body).toEqual({
      mfaRequired: true,
      challengeId: expect.any(String),
      email: 'b***@flow.test',
      expiresAt: expect.any(String),
      resendsLeft: 3,
    });
    expect(mail.sent.map((m) => m.to)).toEqual(['boss@flow.test']);
    const [row] = await sql<{ code_hash: string; ttl: string }>(
      'SELECT code_hash, extract(epoch FROM expires_at - last_sent_at) AS ttl FROM admin_login_challenges',
    );
    expect(row.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.code_hash).not.toContain(mail.lastCode());
    expect(Math.round(Number(row.ttl))).toBe(300);

    const session = await verify(res.body.challengeId, mail.lastCode()).expect(200);

    expect(session.body.user.role).toBe('admin');
    await t.api
      .get('/api/admin/users')
      .set({ Authorization: `Bearer ${session.body.accessToken}` })
      .expect(200);
    const refreshed = await t.api.post('/api/auth/refresh').send({ refreshToken: session.body.refreshToken }).expect(201);
    await t.api
      .get('/api/admin/users')
      .set({ Authorization: `Bearer ${refreshed.body.accessToken}` })
      .expect(200);
    expect((await login().expect(201)).body.mfaRequired).toBe(true);
    expect(await actions()).toEqual(['MFA_CODE_SENT', 'LOGIN_SUCCEEDED', 'MFA_CODE_SENT']);
    const logs = await sql('SELECT DISTINCT actor_id, actor_email, ip FROM audit_logs');
    expect(logs).toEqual([{ actor_id: admin.id, actor_email: 'boss@flow.test', ip: expect.stringContaining('127.0.0.1') }]);
  });

  it('accepts a code once, even when two requests arrive together', async () => {
    const id = await start();

    const results = await Promise.all([verify(id, mail.lastCode()), verify(id, mail.lastCode())]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
    expect(outcome(await verify(id, mail.lastCode()))).toEqual([401, 2221]);
  });

  it('refuses an expired code (2221) and a code from a challenge replaced by a newer login', async () => {
    const first = await start();
    const firstCode = mail.lastCode();
    const second = await start();
    expect(outcome(await verify(first, firstCode))).toEqual([401, 2221]);

    await rewind('expires_at', '6 minutes');

    expect(outcome(await verify(second, mail.lastCode()))).toEqual([401, 2221]);
  });

  it('locks the code after 5 wrong attempts, counting concurrent ones, and keeps it locked', async () => {
    const id = await start();
    const code = mail.lastCode();

    const results = await Promise.all(Array.from({ length: 8 }, () => verify(id, wrong(code))));

    expect(results.map((r) => r.body.errorCode).sort()).toEqual([2220, 2220, 2220, 2220, 2222, 2222, 2222, 2222]);
    expect(outcome(await verify(id, code))).toEqual([401, 2222]);
    expect(outcome(await resend(id))).toEqual([401, 2222]);
    expect(await sql('SELECT failed_attempts FROM admin_login_challenges')).toEqual([{ failed_attempts: 5 }]);
    const failed = await sql(
      "SELECT action, (metadata->>'failedAttempts')::int AS n FROM audit_logs WHERE action <> 'MFA_CODE_SENT' ORDER BY n",
    );
    expect(failed).toEqual([1, 2, 3, 4, 5].map((n) => ({ action: n === 5 ? 'MFA_LOCKED' : 'MFA_CODE_FAILED', n })));
  });

  it('resends at most 3 times, one minute apart, replacing the code without resetting the wrong attempts', async () => {
    const id = await start();
    const firstCode = mail.lastCode();
    await verify(id, wrong(firstCode)).expect(401);
    expect(outcome(await resend(id))).toEqual([429, 2224]);

    for (const left of [2, 1, 0]) {
      await rewind('last_sent_at', '61 seconds');
      expect((await resend(id).expect(200)).body).toEqual({ expiresAt: expect.any(String), resendsLeft: left });
    }
    await rewind('last_sent_at', '61 seconds');

    expect(outcome(await resend(id))).toEqual([429, 2223]);
    expect(mail.sent).toHaveLength(4);
    expect(await sql('SELECT failed_attempts, resend_count FROM admin_login_challenges')).toEqual([
      { failed_attempts: 1, resend_count: 3 },
    ]);
    if (firstCode !== mail.lastCode()) expect(outcome(await verify(id, firstCode))).toEqual([401, 2220]);
    await verify(id, mail.lastCode()).expect(200);
  });

  it('stops resending 15 minutes after the login', async () => {
    const id = await start();
    await rewind('created_at', '16 minutes');
    await rewind('last_sent_at', '16 minutes');

    expect(outcome(await resend(id))).toEqual([401, 2221]);
    expect(outcome(await resend('unknown'))).toEqual([401, 2221]);
  });

  it('allows 5 logins per hour, so signing in again cannot reset the attempts forever', async () => {
    const results = await Promise.all(Array.from({ length: 7 }, () => login()));

    expect(results.map((r) => r.status).sort()).toEqual([201, 201, 201, 201, 201, 429, 429]);
    expect(results.find((r) => r.status === 429)?.body.errorCode).toBe(2225);
  });

  it('issues nothing when the email cannot be sent (503 / 2301) and kills that challenge', async () => {
    mail.state.down = true;

    const res = await login();

    expect(outcome(res)).toEqual([503, 2301]);
    expect(res.body).not.toHaveProperty('accessToken');
    expect(await sql('SELECT 1 FROM admin_login_challenges WHERE superseded_at IS NULL')).toEqual([]);
  });

  it('refuses the code of an admin who was disabled or demoted in the meantime', async () => {
    const id = await start();
    await sql("UPDATE users SET role = 'user' WHERE id = $1", [admin.id]);

    expect(outcome(await verify(id, mail.lastCode()))).toEqual([401, 2221]);
  });

  it('validates the input and keeps the counters inside their CHECK constraints', async () => {
    const id = await start();
    expect((await verify(id, '12ab56')).status).toBe(400);
    expect((await t.api.post('/api/auth/2fa/resend').send({})).status).toBe(400);
    await expect(sql('UPDATE admin_login_challenges SET failed_attempts = 6')).rejects.toThrow('CK_admin_login_challenges_failed_attempts');
    await expect(sql("INSERT INTO audit_logs (id, action) VALUES ('x', 'NOPE')")).rejects.toThrow('CK_audit_logs_action');
  });
});
