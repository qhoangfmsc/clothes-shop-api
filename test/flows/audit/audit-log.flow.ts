import { type Builders, bearer, createBuilders, createTestApp, type TestApp, truncateAll } from '../../support';
import { placeAndPayOrder } from '../order-payment/steps';

/** Nhật ký thao tác nhạy cảm của admin (spec auth/0005). */
describe('Flow: audit log', () => {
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

  const logs = () =>
    t.dataSource.query('SELECT action, actor_id, target_id, metadata, ip FROM audit_logs ORDER BY created_at, action') as Promise<
      { action: string; actor_id: string; target_id: string; metadata: Record<string, unknown>; ip: string }[]
    >;
  const by = (targetId: string, metadata: object = {}) => ({
    actor_id: admin.id,
    target_id: targetId,
    metadata,
    ip: expect.stringContaining('127.0.0.1'),
  });

  it('records a product price change with old and new values, and nothing when the price stays', async () => {
    const product = await b.product();
    const patch = (body: object) => t.api.patch(`/api/admin/products/${product.id}`).set(bearer(t, admin)).send(body);

    await patch({ name: 'Renamed' }).expect(200);
    await patch({ priceVnd: 400_000 }).expect(200);

    expect(await logs()).toEqual([
      {
        action: 'PRODUCT_PRICE_CHANGED',
        ...by(product.id, {
          from: { priceVnd: 350_000, originalPriceVnd: null },
          to: { priceVnd: 400_000, originalPriceVnd: null },
        }),
      },
    ]);
  });

  it('records exchange rate changes and removal, but not banner edits', async () => {
    const put = (key: string, value: string) => t.api.put(`/api/admin/site-config/${key}`).set(bearer(t, admin)).send({ value });

    await put('EXCHANGE_RATE', '{"vndPerUsd":26000}').expect(200);
    await put('SHOP_HERO_BANNERS', '[]').expect(200);
    await t.api.delete('/api/admin/site-config/EXCHANGE_RATE').set(bearer(t, admin)).expect(200);

    expect((await logs()).map((l) => [l.action, l.target_id, l.metadata])).toEqual([
      ['PRICING_CONFIG_CHANGED', 'EXCHANGE_RATE', { from: null, to: '{"vndPerUsd":26000}' }],
      ['PRICING_CONFIG_CHANGED', 'EXCHANGE_RATE', { from: '{"vndPerUsd":26000}', to: null }],
    ]);
  });

  it('records locking, unlocking and permission changes of a user, and nothing for a refused update', async () => {
    const user = await b.user({ permissions: [] });
    const patch = (id: string, body: object) => t.api.patch(`/api/admin/users/${id}`).set(bearer(t, admin)).send(body);

    await patch(user.id, { status: 'disabled' }).expect(200);
    await patch(user.id, { status: 'disabled' }).expect(200);
    await patch(user.id, { status: 'active' }).expect(200);
    await patch(user.id, { permissions: [1000] }).expect(200);
    await patch(admin.id, { status: 'disabled' }).expect(400);

    expect(await logs()).toEqual([
      { action: 'USER_LOCKED', ...by(user.id) },
      { action: 'USER_UNLOCKED', ...by(user.id) },
      { action: 'USER_ACCESS_CHANGED', ...by(user.id, { permissions: { from: [], to: [1000] } }) },
    ]);
  });

  it('records the refund created by cancelling a paid order and its completion, with amount, admin and IP', async () => {
    const { order } = await placeAndPayOrder(t, b);
    await t.api.patch(`/api/admin/orders/${order.id}/status`).set(bearer(t, admin)).send({ status: 'cancelled' }).expect(200);
    const [refund] = (await t.api.get('/api/admin/refunds').set(bearer(t, admin)).expect(200)).body.data;
    const complete = () =>
      t.api.post(`/api/admin/refunds/${refund.id}/complete`).set(bearer(t, admin)).send({ reference: 'FT-AUDIT-1', note: 'ok' });

    await complete().expect(201);
    await complete().expect(400);

    const refundLogs = (await logs()).filter((l) => l.action.startsWith('REFUND'));
    const metadata = { orderId: order.id, amountVnd: refund.amountVnd, reason: 'ADMIN_CANCELLED' };
    expect(refundLogs).toEqual([
      { action: 'REFUND_REQUESTED', ...by(refund.id, metadata) },
      { action: 'REFUND_COMPLETED', ...by(refund.id, metadata) },
    ]);
  });
});
