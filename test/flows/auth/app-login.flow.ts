import { createHash } from 'node:crypto';
import { type Builders, bearer, createBuilders, createTestApp, type TestApp, truncateAll } from '../../support';

/** State một lần cho `/app-login` của app máy tính (spec auth/0007). */
describe('Flow: app login state', () => {
  let t: TestApp;
  let b: Builders;
  let admin: Awaited<ReturnType<Builders['admin']>>;

  beforeAll(async () => {
    t = await createTestApp();
    b = createBuilders(t.dataSource);
  });
  beforeEach(async () => {
    admin = await b.admin();
  });
  afterEach(() => truncateAll(t.dataSource));
  afterAll(() => t.close());

  const issue = async () => (await t.api.post('/api/auth/app-login/state').expect(200)).body.state as string;
  const claim = (state: unknown, user: Parameters<typeof bearer>[1] = admin) =>
    t.api.post('/api/auth/app-login/claim').set(bearer(t, user)).send({ state });
  const outcome = (res: { status: number; body: { errorCode?: number; message?: string } }) => [res.status, res.body.errorCode];
  const sql = <R = Record<string, unknown>>(query: string, params: unknown[] = []) => t.dataSource.query(query, params) as Promise<R[]>;
  const rows = () =>
    sql<{ state_hash: string; used_at: Date | null; user_id: string | null; ttl: string }>(
      'SELECT state_hash, used_at, user_id, extract(epoch FROM expires_at - created_at) AS ttl FROM app_login_states',
    );
  const expireAll = () => sql("UPDATE app_login_states SET expires_at = now() - interval '1 second'");

  it('issues a random state, stores only its hash, and lets an admin claim it once', async () => {
    const res = await t.api.post('/api/auth/app-login/state').expect(200);

    expect(res.body).toEqual({ state: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), expiresIn: 300 });
    const [issued] = await rows();
    expect(issued.state_hash).toBe(createHash('sha256').update(res.body.state).digest('hex'));
    expect(issued).toMatchObject({ used_at: null, user_id: null });
    expect(Math.round(Number(issued.ttl))).toBe(300);

    await claim(res.body.state).expect(204);

    const [used] = await rows();
    expect(used).toMatchObject({ used_at: expect.any(Date), user_id: admin.id });
  });

  it('gives the same answer (400 / 2230) for a used, an expired and a never issued state', async () => {
    const used = await issue();
    await claim(used).expect(204);
    const reused = await claim(used);
    const expired = await issue();
    await expireAll();
    const late = await claim(expired);
    const unknown = await claim('a'.repeat(43));

    for (const res of [reused, late, unknown]) expect(outcome(res)).toEqual([400, 2230]);
    expect(new Set([reused, late, unknown].map((res) => res.body.message)).size).toBe(1);
  });

  it.each([undefined, 123, 'short', 'a'.repeat(129), `${'a'.repeat(20)}=`])('rejects the malformed state %p with 400', async (state) => {
    await claim(state).expect(400);
  });

  it('refuses a non-admin (403 / 9001) and leaves the state usable', async () => {
    const state = await issue();
    const user = await b.user();

    expect(outcome(await claim(state, user))).toEqual([403, 9001]);

    expect((await rows())[0].used_at).toBeNull();
    await claim(state).expect(204);
  });

  it('lets only one of two concurrent claims win', async () => {
    const state = await issue();

    const results = await Promise.all([claim(state), claim(state)]);

    expect(results.map((res) => res.status).sort()).toEqual([204, 400]);
  });

  it('removes expired states when a new one is issued', async () => {
    await issue();
    await expireAll();

    await issue();

    expect(await rows()).toHaveLength(1);
  });

  it('cannot store the same state twice (UQ_app_login_states_state_hash)', async () => {
    const insert = (id: string) => sql('INSERT INTO app_login_states (id, state_hash, expires_at) VALUES ($1, $2, now())', [id, 'h']);
    await insert('first');

    await expect(insert('second')).rejects.toMatchObject({ driverError: { constraint: 'UQ_app_login_states_state_hash' } });
  });
});
