import { ValidationPipe } from '@nestjs/common';
import { AdminOrderQueryDto } from '../order/query/dtos/admin-order-query.dto';
import { ORDER_NEEDS_ACTION_SQL } from '../order/query/order-needs-action.util';
import { OrderQueryService } from '../order/query/order-query.service';
import { AdminPaymentTransactionQueryDto } from '../payment/transaction/dtos/admin-payment-transaction-query.dto';
import { TRANSACTION_NEEDS_REVIEW_SQL } from '../payment/transaction/payment-needs-review.util';
import { PaymentTransactionQueryService } from '../payment/transaction/payment-transaction-query.service';
import { PendingCountService } from './pending-count.service';

/** Query builder giả ghi lại các điều kiện được thêm vào */
function fakeQb(count = 7) {
  const wheres: [string, any?][] = [];
  const qb: any = {
    wheres,
    leftJoinAndSelect: () => qb,
    leftJoin: () => qb,
    addSelect: () => qb,
    where: (sql: string, params?: any) => {
      wheres.push([sql, params]);
      return qb;
    },
    andWhere: (sql: string, params?: any) => {
      wheres.push([sql, params]);
      return qb;
    },
    orderBy: () => qb,
    skip: () => qb,
    take: () => qb,
    getManyAndCount: async () => [[], 0],
    getCount: async () => count,
  };
  return qb;
}

describe('PendingCountService', () => {
  it('starts all five COUNTs in parallel and returns every key, zero included', async () => {
    const started: string[] = [];
    const slow = (name: string, value: number) =>
      jest.fn(() => {
        started.push(name);
        return new Promise<number>((resolve) => setTimeout(() => resolve(value), 20));
      });
    const service = new PendingCountService(
      { countNeedsAction: slow('orders', 1) } as any,
      { countNeedsReview: slow('payments', 2) } as any,
      { countRequested: slow('refunds', 3) } as any,
      { countRequested: slow('returns', 0) } as any,
      { countAwaitingReply: slow('reviews', 5) } as any,
    );

    const run = service.get();

    expect(started).toEqual(['orders', 'payments', 'refunds', 'returns', 'reviews']);
    expect(await run).toEqual({ data: { orders: 1, payments: 2, refunds: 3, returns: 0, reviews: 5 } });
  });
});

describe('the list filters and the counts share one condition', () => {
  it('orders: needsAction=true adds the shared SQL to the list, and the count uses the same SQL', async () => {
    const listQb = fakeQb();
    const countQb = fakeQb(5);
    const orderRepo: any = { createQueryBuilder: jest.fn().mockReturnValueOnce(listQb).mockReturnValueOnce(countQb) };
    const service = new OrderQueryService(orderRepo, {} as any, {} as any);

    await service.findAllAdmin({ needsAction: true });
    expect(listQb.wheres.map(([sql]: any) => sql)).toContain(ORDER_NEEDS_ACTION_SQL);

    expect(await service.countNeedsAction()).toBe(5);
    expect(countQb.wheres.map(([sql]: any) => sql)).toEqual([ORDER_NEEDS_ACTION_SQL]);
  });

  it.each([[undefined], [false]])('orders: needsAction=%s does not filter', async (needsAction) => {
    const qb = fakeQb();
    const service = new OrderQueryService({ createQueryBuilder: () => qb } as any, {} as any, {} as any);
    await service.findAllAdmin({ needsAction });
    expect(qb.wheres.map(([sql]: any) => sql)).not.toContain(ORDER_NEEDS_ACTION_SQL);
  });

  it('orders: combines with the other filters instead of replacing them', async () => {
    const qb = fakeQb();
    const service = new OrderQueryService({ createQueryBuilder: () => qb } as any, {} as any, {} as any);
    await service.findAllAdmin({ needsAction: true, status: 'pending', paymentStatus: 'unpaid', search: 'abc', userId: 'u1' });
    const sqls = qb.wheres.map(([sql]: any) => sql);
    expect(sqls).toEqual(
      expect.arrayContaining([ORDER_NEEDS_ACTION_SQL, 'o.status = :status', 'o.payment_status = :paymentStatus', 'o.user_id = :userId']),
    );
    expect(sqls.some((sql: string) => sql.includes('ILIKE :search'))).toBe(true);
  });

  it('transactions: needsReview=true adds the shared SQL to the list, and the count uses the same SQL', async () => {
    const listQb = fakeQb();
    const countQb = fakeQb(2);
    const transactionRepo: any = { createQueryBuilder: jest.fn().mockReturnValueOnce(listQb).mockReturnValueOnce(countQb) };
    const service = new PaymentTransactionQueryService(transactionRepo, { getVndPerUsd: async () => 25000 } as any);

    await service.findTransactionsAdmin({ needsReview: true, verificationStatus: 'LATE' });
    expect(listQb.wheres.map(([sql]: any) => sql)).toEqual(
      expect.arrayContaining([TRANSACTION_NEEDS_REVIEW_SQL, 't.verification_status = :verificationStatus']),
    );

    expect(await service.countNeedsReview()).toBe(2);
    expect(countQb.wheres.map(([sql]: any) => sql)).toEqual([TRANSACTION_NEEDS_REVIEW_SQL]);
  });

  it('transactions: no needsReview → the list is not filtered', async () => {
    const qb = fakeQb();
    const service = new PaymentTransactionQueryService({ createQueryBuilder: () => qb } as any, { getVndPerUsd: async () => 25000 } as any);
    await service.findTransactionsAdmin({});
    expect(qb.wheres.map(([sql]: any) => sql)).not.toContain(TRANSACTION_NEEDS_REVIEW_SQL);
  });

  it('the SQL conditions encode the agreed rules', () => {
    expect(ORDER_NEEDS_ACTION_SQL).toContain("o.status IN ('pending', 'confirmed')");
    expect(ORDER_NEEDS_ACTION_SQL).toContain("pa.status = 'PENDING' AND pa.expires_at > now()");
    expect(ORDER_NEEDS_ACTION_SQL).not.toMatch(/shipping|delivered|completed|cancelled/);
    expect(TRANSACTION_NEEDS_REVIEW_SQL).toContain("'UNMATCHED', 'AMOUNT_MISMATCH', 'LATE', 'NOT_PAYABLE'");
    for (const excluded of ['MATCHED', 'MANUALLY_CONFIRMED', 'DUPLICATE_PAYMENT', 'IGNORED', 'ACCOUNT_MISMATCH']) {
      expect(TRANSACTION_NEEDS_REVIEW_SQL).not.toContain(`'${excluded}'`);
    }
  });
});

describe('boolean filters in the query string', () => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true });
  const parse = (metatype: any, value: any) => pipe.transform(value, { type: 'query', metatype });

  it.each([
    [AdminOrderQueryDto, 'needsAction'],
    [AdminPaymentTransactionQueryDto, 'needsReview'],
  ])('%p.%s: "true" → true, "false" → false (not coerced to true), absent → undefined', async (dto, field) => {
    expect(((await parse(dto, { [field]: 'true' })) as any)[field]).toBe(true);
    expect(((await parse(dto, { [field]: 'false' })) as any)[field]).toBe(false);
    expect(((await parse(dto, {})) as any)[field]).toBeUndefined();
  });

  it.each([
    [AdminOrderQueryDto, 'needsAction'],
    [AdminPaymentTransactionQueryDto, 'needsReview'],
  ])('%p.%s rejects anything other than true/false → 400', async (dto, field) => {
    for (const bad of ['yes', '1', '0', 'TRUE', '']) {
      await expect(parse(dto, { [field]: bad })).rejects.toBeDefined();
    }
  });

  it('combines with the standard list params (defaults 1/25)', async () => {
    expect(await parse(AdminOrderQueryDto, { needsAction: 'true', search: 'x', sort: 'total', page: '2', limit: '10' })).toMatchObject({
      needsAction: true,
      search: 'x',
      sort: 'total',
      page: 2,
      limit: 10,
    });
    expect(await parse(AdminPaymentTransactionQueryDto, { needsReview: 'true' })).toMatchObject({ page: 1, limit: 25 });
  });
});
