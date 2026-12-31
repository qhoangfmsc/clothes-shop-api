import { AdminOnly } from '@common/decorator/admin-only.decorator';
import { Permissions } from '@common/decorator/permissions.decorator';
import { Permission } from '@common/permissions/permissions.constant';
import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PendingCountService } from './pending-count.service';

@ApiTags('Admin — Pending counts')
@Controller('api/admin/pending-counts')
@AdminOnly()
@ApiBearerAuth()
export class PendingCountController {
  constructor(private readonly pendingCountService: PendingCountService) {}

  @Get()
  @ApiOperation({
    summary: '[Admin] Số việc đang chờ xử lý cho badge ở menu admin',
    description: [
      'Chỉ admin; luôn trả đủ năm key. Chỉ trả số.',
      '- `orders`: đơn `pending`/`confirmed`, trừ đơn `pending` chưa thanh toán đang có mã QR còn hạn. Danh sách: GET /api/admin/orders?needsAction=true',
      '- `payments`: giao dịch UNMATCHED/AMOUNT_MISMATCH/LATE/NOT_PAYABLE chưa gắn đơn, hoặc gắn vào đơn chưa thanh toán và chưa huỷ. Danh sách: GET /api/admin/payments/transactions?needsReview=true',
      '- `refunds`: khoản hoàn REQUESTED. Danh sách: GET /api/admin/refunds?status=REQUESTED',
      '- `returns`: yêu cầu trả hàng REQUESTED (chờ duyệt; APPROVED không tính). Danh sách: GET /api/admin/returns?status=REQUESTED',
      '- `reviews`: đánh giá đang hiển thị (PUBLISHED) mà cửa hàng chưa phản hồi. Danh sách: GET /api/admin/reviews?status=PUBLISHED&replied=false',
    ].join('\n'),
  })
  @ApiOkResponse({
    schema: {
      example: { data: { orders: 3, payments: 2, refunds: 1, returns: 4, reviews: 9 } },
    },
  })
  @Permissions(Permission.ORDER_ADMIN_VIEW, Permission.PAYMENT_ADMIN_VIEW, Permission.RETURN_ADMIN_VIEW, Permission.REVIEW_ADMIN_VIEW)
  get() {
    return this.pendingCountService.get();
  }
}
