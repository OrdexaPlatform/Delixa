/** Typed re-export of the Arabic label maps in labels.mjs (tested by tests/labels.test.mjs). */
import {
  ORDER_LABELS,
  RETURN_LABELS,
  PAYMENT_LABELS,
  COURIER_LABELS,
  PAYMENT_METHOD_LABELS,
  REASON_LABELS,
  pickLabel,
  orderStatusLabelAr as orderStatus,
  returnStatusLabelAr as returnStatus,
  paymentStatusLabelAr as paymentStatus,
  courierStatusLabelAr as courierStatus,
  paymentMethodLabelAr as paymentMethod,
  returnReasonLabelAr as returnReason,
} from './labels.mjs';

export {
  ORDER_LABELS,
  RETURN_LABELS,
  PAYMENT_LABELS,
  COURIER_LABELS,
  PAYMENT_METHOD_LABELS,
  REASON_LABELS,
  pickLabel,
};

export const orderStatusLabelAr = (status?: string): string => orderStatus(status);
export const returnStatusLabelAr = (status?: string): string => returnStatus(status);
export const paymentStatusLabelAr = (status?: string): string => paymentStatus(status);
export const courierStatusLabelAr = (status?: string): string => courierStatus(status);
export const paymentMethodLabelAr = (method?: string): string => paymentMethod(method);
export const returnReasonLabelAr = (reason?: string): string => returnReason(reason);
