/**
 * Error Code System
 *
 * Format: [MM][EE] - 4 chữ số
 * - MM: Module prefix (2 chữ số) - unique cho mỗi module
 * - EE: Error code trong module (2 chữ số) - mô tả lỗi cụ thể
 */

// ============================================
// PRODUCT MODULE ERRORS (10xx)
// ============================================
export enum EProductErrorCode {
  PRODUCT_NOT_FOUND = 1001,
  PRODUCT_SLUG_DUPLICATE = 1002,
  PRODUCT_SKU_DUPLICATE = 1003,
  PRODUCT_CATEGORY_NOT_FOUND = 1004,
  PRODUCT_SUBCATEGORY_MISMATCH = 1005,
  PRODUCT_INVALID_PRICE = 1009,
}

// ============================================
// CATEGORY MODULE ERRORS (11xx)
// ============================================
export enum ECategoryErrorCode {
  CATEGORY_NOT_FOUND = 1101,
  CATEGORY_SLUG_DUPLICATE = 1102,
  CATEGORY_SUBSLUG_DUPLICATE = 1103,
  CATEGORY_HAS_PRODUCTS = 1104,
  CATEGORY_SUBCATEGORY_HAS_PRODUCTS = 1105,
  CATEGORY_REORDER_DUPLICATE_ID = 1106,
  CATEGORY_REORDER_INCOMPLETE = 1107,
  CATEGORY_PRIORITY_OUT_OF_RANGE = 1108,
}

// ============================================
// COLLECTION MODULE ERRORS (12xx)
// ============================================
export enum ECollectionErrorCode {
  COLLECTION_NOT_FOUND = 1201,
  COLLECTION_SLUG_DUPLICATE = 1202,
  COLLECTION_PRODUCT_NOT_FOUND = 1203,
}

// ============================================
// ORDER MODULE ERRORS (13xx)
// ============================================
export enum EOrderErrorCode {
  ORDER_NOT_FOUND = 1301,
  ORDER_STATUS_INVALID_TRANSITION = 1302,
  ORDER_PRODUCT_NOT_ORDERABLE = 1303,
  ORDER_ADDRESS_REQUIRED = 1304,
  ORDER_PICKUP_CONTACT_REQUIRED = 1305,
  ORDER_PICKUP_CONTACT_NOT_ALLOWED = 1306,
  ORDER_CANCEL_PAID_NOT_ALLOWED = 1307,
  ORDER_CART_ITEMS_INVALID = 1308,
  ORDER_CART_EMPTY = 1309,
  ORDER_PRODUCT_UNAVAILABLE = 1310,
  ORDER_CANCEL_NOT_ALLOWED = 1311,
  ORDER_ALREADY_CANCELLED = 1312,
}

// ============================================
// USER MODULE ERRORS (14xx)
// ============================================
export enum EUserErrorCode {
  USER_NOT_FOUND = 1401,
  USER_CANNOT_MODIFY_SELF = 1402,
}

// ============================================
// SITE CONFIG MODULE ERRORS (15xx)
// ============================================
export enum ESiteConfigErrorCode {
  SITE_CONFIG_NOT_FOUND = 1501,
  SITE_CONFIG_KEY_INVALID = 1502,
  SITE_CONFIG_VALUE_INVALID = 1503,
}

// ============================================
// MEDIA MODULE ERRORS (16xx)
// ============================================
export enum EMediaErrorCode {
  MEDIA_NOT_CONFIGURED = 1601,
  MEDIA_FILE_REQUIRED = 1602,
  MEDIA_INVALID_TYPE = 1603,
  MEDIA_FILE_NOT_FOUND = 1604,
  MEDIA_STORAGE_ERROR = 1605,
  MEDIA_FILE_TOO_LARGE = 1606,
  MEDIA_UPLOAD_LIMIT_REACHED = 1607,
}

// ============================================
// PAYMENT MODULE ERRORS (17xx)
// ============================================
export enum EPaymentErrorCode {
  PAYMENT_NOT_CONFIGURED = 1701,
  PAYMENT_ORDER_NOT_PAYABLE = 1702,
  PAYMENT_ATTEMPT_NOT_FOUND = 1703,
  PAYMENT_INVALID_SIGNATURE = 1704,
  PAYMENT_INVALID_PAYLOAD = 1705,
  PAYMENT_CODE_GENERATION_FAILED = 1706,
  PAYMENT_CONFIRM_INPUT_INVALID = 1707,
  PAYMENT_TRANSACTION_NOT_FOUND = 1708,
  PAYMENT_TRANSACTION_NOT_CONFIRMABLE = 1709,
  PAYMENT_AMOUNT_MISMATCH = 1710,
  REFUND_NOT_FOUND = 1711,
  REFUND_NOT_ALLOWED = 1712,
  REFUND_NOT_PENDING = 1713,
  REFUND_REFERENCE_DUPLICATE = 1714,
}

// ============================================
// RETURN MODULE ERRORS (18xx)
// ============================================
export enum EReturnErrorCode {
  RETURN_NOT_FOUND = 1801,
  RETURN_NOT_ALLOWED = 1802,
  RETURN_ITEM_INVALID = 1803,
  RETURN_INVALID_STATE = 1804,
  RETURN_RECEIVE_INVALID = 1805,
}

// ============================================
// REVIEW MODULE ERRORS (19xx)
// ============================================
export enum EReviewErrorCode {
  REVIEW_NOT_FOUND = 1901,
  REVIEW_NOT_ALLOWED = 1902,
  REVIEW_ALREADY_EXISTS = 1903,
  REVIEW_EDIT_NOT_ALLOWED = 1904,
  REVIEW_CONTENT_NOT_ALLOWED = 1905,
  REVIEW_INVALID_STATE = 1906,
  REVIEW_VOTE_OWN = 1907,
  REVIEW_IMAGE_INVALID = 1908,
  REVIEW_NOTHING_TO_UPDATE = 1909,
}

// ============================================
// CART MODULE ERRORS (20xx)
// ============================================
export enum ECartErrorCode {
  CART_NOT_FOUND = 2001,
  CART_ITEM_NOT_FOUND = 2002,
  CART_PRODUCT_UNAVAILABLE = 2003,
  CART_QUANTITY_LIMIT = 2004,
}

// ============================================
// ADDRESS MODULE ERRORS (21xx)
// ============================================
export enum EAddressErrorCode {
  ADDRESS_NOT_FOUND = 2101,
}

// ============================================
// AUTH MODULE ERRORS (22xx)
// ============================================
export enum EAuthErrorCode {
  AUTH_USER_NOT_FOUND = 2201,
  AUTH_REFRESH_TOKEN_INVALID = 2202,
  AUTH_USER_DISABLED = 2203,
  AUTH_GOOGLE_TOKEN_INVALID = 2210,
  AUTH_GOOGLE_EXCHANGE_FAILED = 2211,
  AUTH_GOOGLE_VERIFY_FAILED = 2212,
  AUTH_MFA_CODE_INVALID = 2220,
  AUTH_MFA_CHALLENGE_INVALID = 2221,
  AUTH_MFA_LOCKED = 2222,
  AUTH_MFA_RESEND_LIMIT = 2223,
  AUTH_MFA_RESEND_TOO_SOON = 2224,
  AUTH_MFA_TOO_MANY_REQUESTS = 2225,
  AUTH_APP_LOGIN_STATE_INVALID = 2230,
}

// ============================================
// MAIL MODULE ERRORS (23xx)
// ============================================
export enum EMailErrorCode {
  MAIL_SEND_FAILED = 2301,
}

// ============================================
// PERMISSION ERRORS (90xx)
// ============================================
export enum EPermissionErrorCode {
  PERMISSION_DENIED = 9001,
  NO_PERMISSION_DEFINED = 9002,
}

// ============================================
// RATE LIMIT ERRORS (92xx)
// ============================================
export enum ERateLimitErrorCode {
  RATE_LIMITED = 9201,
}

// ============================================
// DATABASE INTEGRITY ERRORS (91xx) — lưới an toàn của AllExceptionFilter cho vi phạm ràng buộc chưa được ánh xạ riêng
// ============================================
export enum EDatabaseErrorCode {
  DB_NOT_NULL_VIOLATION = 9101,
  DB_CHECK_VIOLATION = 9102,
  DB_UNIQUE_VIOLATION = 9103,
  DB_FOREIGN_KEY_VIOLATION = 9104,
}

// ============================================
// ERROR MESSAGES - Map error code to message
// ============================================
export const ErrorMessages: Record<number, string> = {
  [ERateLimitErrorCode.RATE_LIMITED]: 'Too many requests, please try again later',
  [EDatabaseErrorCode.DB_NOT_NULL_VIOLATION]: 'A required value is missing',
  [EDatabaseErrorCode.DB_CHECK_VIOLATION]: 'A value is outside the allowed range',
  [EDatabaseErrorCode.DB_UNIQUE_VIOLATION]: 'This value already exists',
  [EDatabaseErrorCode.DB_FOREIGN_KEY_VIOLATION]: 'This record conflicts with related data',
  [EProductErrorCode.PRODUCT_NOT_FOUND]: 'Product not found',
  [EProductErrorCode.PRODUCT_SLUG_DUPLICATE]: 'Product slug already exists',
  [EProductErrorCode.PRODUCT_SKU_DUPLICATE]: 'Product SKU already exists',
  [EProductErrorCode.PRODUCT_CATEGORY_NOT_FOUND]: 'Category or subcategory not found',
  [EProductErrorCode.PRODUCT_SUBCATEGORY_MISMATCH]: 'Subcategory does not belong to the specified category',
  [EProductErrorCode.PRODUCT_INVALID_PRICE]: 'originalPrice must be greater than or equal to price',
  [ECategoryErrorCode.CATEGORY_NOT_FOUND]: 'Category not found',
  [ECategoryErrorCode.CATEGORY_SLUG_DUPLICATE]: 'Category slug already exists',
  [ECategoryErrorCode.CATEGORY_SUBSLUG_DUPLICATE]: 'Subcategory slug must be unique within a category',
  [ECategoryErrorCode.CATEGORY_HAS_PRODUCTS]: 'Cannot delete category — products still reference it',
  [ECategoryErrorCode.CATEGORY_SUBCATEGORY_HAS_PRODUCTS]: 'Cannot remove subcategory — products still reference it',
  [ECategoryErrorCode.CATEGORY_REORDER_DUPLICATE_ID]: 'Duplicate category id in reorder request',
  [ECategoryErrorCode.CATEGORY_REORDER_INCOMPLETE]: 'Reorder request must contain every category exactly once',
  [ECategoryErrorCode.CATEGORY_PRIORITY_OUT_OF_RANGE]: 'Priority is out of range',
  [ECollectionErrorCode.COLLECTION_NOT_FOUND]: 'Collection not found',
  [ECollectionErrorCode.COLLECTION_SLUG_DUPLICATE]: 'Collection slug already exists',
  [ECollectionErrorCode.COLLECTION_PRODUCT_NOT_FOUND]: 'One or more products not found',
  [EOrderErrorCode.ORDER_NOT_FOUND]: 'Order not found',
  [EOrderErrorCode.ORDER_STATUS_INVALID_TRANSITION]: 'Invalid status transition',
  [EOrderErrorCode.ORDER_PRODUCT_NOT_ORDERABLE]: 'Some products cannot be ordered (sold out or custom order)',
  [EOrderErrorCode.ORDER_ADDRESS_REQUIRED]: 'addressId is required for this shipping method',
  [EOrderErrorCode.ORDER_PICKUP_CONTACT_REQUIRED]: 'pickupContact is required for store-pickup when addressId is not sent',
  [EOrderErrorCode.ORDER_PICKUP_CONTACT_NOT_ALLOWED]: 'pickupContact is only allowed for store-pickup',
  [EOrderErrorCode.ORDER_CANCEL_PAID_NOT_ALLOWED]: 'This order has been paid and cannot be cancelled online — please contact the shop',
  [EOrderErrorCode.ORDER_CART_ITEMS_INVALID]: 'Some selected cart items do not exist in your cart',
  [EOrderErrorCode.ORDER_CART_EMPTY]: 'Cart is empty',
  [EOrderErrorCode.ORDER_PRODUCT_UNAVAILABLE]: 'Some products are no longer available',
  [EOrderErrorCode.ORDER_CANCEL_NOT_ALLOWED]: 'Only pending orders can be cancelled',
  [EOrderErrorCode.ORDER_ALREADY_CANCELLED]: 'Order has already been cancelled',
  [EUserErrorCode.USER_NOT_FOUND]: 'User not found',
  [EUserErrorCode.USER_CANNOT_MODIFY_SELF]: 'Cannot modify your own role or status',
  [ESiteConfigErrorCode.SITE_CONFIG_NOT_FOUND]: 'Site config not found',
  [ESiteConfigErrorCode.SITE_CONFIG_KEY_INVALID]: 'Invalid site config key',
  [ESiteConfigErrorCode.SITE_CONFIG_VALUE_INVALID]: 'Invalid site config value',
  [EMediaErrorCode.MEDIA_NOT_CONFIGURED]: 'Media storage is not configured',
  [EMediaErrorCode.MEDIA_FILE_REQUIRED]: 'Multipart field "file" is required',
  [EMediaErrorCode.MEDIA_INVALID_TYPE]: 'Unsupported file type — only JPEG, PNG, WebP, GIF, AVIF images are allowed',
  [EMediaErrorCode.MEDIA_FILE_NOT_FOUND]: 'Media file not found',
  [EMediaErrorCode.MEDIA_STORAGE_ERROR]: 'Media storage request failed',
  [EMediaErrorCode.MEDIA_FILE_TOO_LARGE]: 'File is too large for media storage',
  [EMediaErrorCode.MEDIA_UPLOAD_LIMIT_REACHED]: 'Too many uploads in the last 24 hours — please try again later',
  [EPaymentErrorCode.PAYMENT_NOT_CONFIGURED]: 'Payment is not configured',
  [EPaymentErrorCode.PAYMENT_ORDER_NOT_PAYABLE]: 'Order cannot be paid (already paid or cancelled)',
  [EPaymentErrorCode.PAYMENT_ATTEMPT_NOT_FOUND]: 'No payment session for this order',
  [EPaymentErrorCode.PAYMENT_INVALID_SIGNATURE]: 'Invalid webhook signature',
  [EPaymentErrorCode.PAYMENT_INVALID_PAYLOAD]: 'Invalid webhook payload',
  [EPaymentErrorCode.PAYMENT_CODE_GENERATION_FAILED]: 'Could not generate a unique transfer code',
  [EPaymentErrorCode.PAYMENT_CONFIRM_INPUT_INVALID]: 'Send either transactionId, or reference + amountVnd',
  [EPaymentErrorCode.PAYMENT_TRANSACTION_NOT_FOUND]: 'Payment transaction not found',
  [EPaymentErrorCode.PAYMENT_TRANSACTION_NOT_CONFIRMABLE]: 'This transaction cannot be used to confirm the payment',
  [EPaymentErrorCode.PAYMENT_AMOUNT_MISMATCH]: 'Transaction amount does not match the amount of the payment session',
  [EPaymentErrorCode.REFUND_NOT_FOUND]: 'Refund not found',
  [EPaymentErrorCode.REFUND_NOT_ALLOWED]: 'This order cannot be refunded',
  [EPaymentErrorCode.REFUND_NOT_PENDING]: 'This refund has already been processed',
  [EPaymentErrorCode.REFUND_REFERENCE_DUPLICATE]: 'This bank reference is already used by another refund',
  [EReturnErrorCode.RETURN_NOT_FOUND]: 'Return request not found',
  [EReturnErrorCode.RETURN_NOT_ALLOWED]: 'This order cannot be returned',
  [EReturnErrorCode.RETURN_ITEM_INVALID]: 'Invalid items in the return request',
  [EReturnErrorCode.RETURN_INVALID_STATE]: 'This action is not allowed for the current status of the return request',
  [EReturnErrorCode.RETURN_RECEIVE_INVALID]: 'Invalid data to confirm the received goods',
  [EReviewErrorCode.REVIEW_NOT_FOUND]: 'Review not found',
  [EReviewErrorCode.REVIEW_NOT_ALLOWED]: 'This order item cannot be reviewed',
  [EReviewErrorCode.REVIEW_ALREADY_EXISTS]: 'This order item has already been reviewed',
  [EReviewErrorCode.REVIEW_EDIT_NOT_ALLOWED]: 'This review can no longer be edited',
  [EReviewErrorCode.REVIEW_CONTENT_NOT_ALLOWED]: 'Reviews cannot contain links',
  [EReviewErrorCode.REVIEW_INVALID_STATE]: 'This action is not allowed for the current status of the review',
  [EReviewErrorCode.REVIEW_VOTE_OWN]: 'You cannot vote on your own review',
  [EReviewErrorCode.REVIEW_IMAGE_INVALID]: 'Review images must be images you uploaded through the review upload endpoint',
  [EReviewErrorCode.REVIEW_NOTHING_TO_UPDATE]: 'Nothing to update',
  [ECartErrorCode.CART_NOT_FOUND]: 'Cart not found',
  [ECartErrorCode.CART_ITEM_NOT_FOUND]: 'Cart item not found',
  [ECartErrorCode.CART_PRODUCT_UNAVAILABLE]: 'Product is not available',
  [ECartErrorCode.CART_QUANTITY_LIMIT]: 'Cart item quantity limit reached',
  [EAddressErrorCode.ADDRESS_NOT_FOUND]: 'Address not found',
  [EAuthErrorCode.AUTH_USER_NOT_FOUND]: 'User not found',
  [EAuthErrorCode.AUTH_REFRESH_TOKEN_INVALID]: 'Invalid refresh token',
  [EAuthErrorCode.AUTH_USER_DISABLED]: 'User account is disabled',
  [EAuthErrorCode.AUTH_GOOGLE_TOKEN_INVALID]: 'Invalid Google token',
  [EAuthErrorCode.AUTH_GOOGLE_EXCHANGE_FAILED]: 'Failed to exchange authorization code',
  [EAuthErrorCode.AUTH_GOOGLE_VERIFY_FAILED]: 'Failed to verify Google access token',
  [EAuthErrorCode.AUTH_MFA_CODE_INVALID]: 'Invalid verification code',
  [EAuthErrorCode.AUTH_MFA_CHALLENGE_INVALID]: 'This login session has expired, please sign in again',
  [EAuthErrorCode.AUTH_MFA_LOCKED]: 'Too many wrong codes, please sign in again',
  [EAuthErrorCode.AUTH_MFA_RESEND_LIMIT]: 'No more codes can be sent for this login, please sign in again',
  [EAuthErrorCode.AUTH_MFA_RESEND_TOO_SOON]: 'Please wait a minute before asking for a new code',
  [EAuthErrorCode.AUTH_MFA_TOO_MANY_REQUESTS]: 'Too many verification codes requested, please try again later',
  [EAuthErrorCode.AUTH_APP_LOGIN_STATE_INVALID]: 'This app login link is no longer valid, please start again from the app',
  [EMailErrorCode.MAIL_SEND_FAILED]: 'Could not send the email, please try again later',
};
