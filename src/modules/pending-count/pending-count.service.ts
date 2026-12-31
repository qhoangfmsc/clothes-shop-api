import { Injectable } from '@nestjs/common';
import { OrderQueryService } from '../order/query/order-query.service';
import { PaymentTransactionQueryService } from '../payment/transaction/payment-transaction-query.service';
import { RefundQueryService } from '../refund/refund-query.service';
import { ReturnProcessingQueryService } from '../return/processing/return-processing-query.service';
import { ReviewModerationQueryService } from '../review/moderation/review-moderation-query.service';

export type PendingCounts = Record<'orders' | 'payments' | 'refunds' | 'returns' | 'reviews', number>;

/**
 * Số việc đang chờ admin xử lý, hiện thành badge ở menu admin. Mỗi số là một COUNT chạy trên điều kiện DÙNG CHUNG với bộ lọc danh sách
 * tương ứng (nên số ở menu luôn bằng `total` của danh sách đã lọc).
 */
@Injectable()
export class PendingCountService {
  constructor(
    private readonly orderQueryService: OrderQueryService,
    private readonly paymentService: PaymentTransactionQueryService,
    private readonly refundService: RefundQueryService,
    private readonly returnService: ReturnProcessingQueryService,
    private readonly reviewService: ReviewModerationQueryService,
  ) {}

  async get(): Promise<{ data: PendingCounts }> {
    const [orders, payments, refunds, returns, reviews] = await Promise.all([
      this.orderQueryService.countNeedsAction(),
      this.paymentService.countNeedsReview(),
      this.refundService.countRequested(),
      this.returnService.countRequested(),
      this.reviewService.countAwaitingReply(),
    ]);
    return { data: { orders, payments, refunds, returns, reviews } };
  }
}
