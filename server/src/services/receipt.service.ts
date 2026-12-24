import type {
  DateFormat,
  ReceiptPaperSize,
  ReceiptView,
  TimeFormat,
} from '@restaurant/shared';
import {
  DATE_FORMATS,
  RECEIPT_PAPER_SIZES,
  TIME_FORMATS,
} from '@restaurant/shared';
import { prisma } from '../config/prisma.js';
import { ApiError } from '../utils/ApiError.js';
import { getOrder } from './order.service.js';
import { listOrderPayments } from './payment.service.js';

/**
 * Customer receipt payload (module 7 + payments module 9): order snapshot,
 * payment history, restaurant branding and the settings that control what the
 * printed receipt shows.
 */
export async function buildReceipt(orderId: string): Promise<ReceiptView> {
  const settings = await prisma.restaurantSettings.findFirst({ include: { restaurant: true } });
  if (!settings) {
    throw ApiError.notFound('Restaurant settings not found');
  }
  const order = await getOrder(orderId);
  const payments = await listOrderPayments(orderId);

  return {
    order,
    restaurantName: settings.restaurant.name,
    restaurantAddress: settings.restaurant.address,
    restaurantPhone: settings.restaurant.phone,
    restaurantEmail: settings.restaurant.email,
    restaurantLogoUrl: settings.restaurant.logoUrl,
    currency: settings.restaurant.currency || settings.currency,
    receiptHeader: settings.receiptHeader,
    receiptFooter: settings.receiptFooter,
    showTaxOnReceipt: settings.showTaxOnReceipt,
    showServiceChargeOnReceipt: settings.showServiceChargeOnReceipt,
    showLogoOnReceipt: settings.showLogoOnReceipt,
    showCustomerOnReceipt: settings.showCustomerOnReceipt,
    showOrderNumberOnReceipt: settings.showOrderNumberOnReceipt,
    receiptPaperSize: (RECEIPT_PAPER_SIZES as readonly string[]).includes(settings.receiptPaperSize)
      ? (settings.receiptPaperSize as ReceiptPaperSize)
      : '80mm',
    autoPrintReceipt: settings.autoPrintReceipt,
    taxEnabled: settings.taxEnabled,
    taxInclusive: settings.taxInclusive,
    timezone: settings.timezone || 'UTC',
    dateFormat: (DATE_FORMATS as readonly string[]).includes(settings.dateFormat)
      ? (settings.dateFormat as DateFormat)
      : 'MM/DD/YYYY',
    timeFormat: (TIME_FORMATS as readonly string[]).includes(settings.timeFormat)
      ? (settings.timeFormat as TimeFormat)
      : '12h',
    serviceChargePct: settings.serviceChargePct.toString(),
    taxPercentage: settings.taxPercentage.toString(),
    payments,
    printedAt: new Date().toISOString(),
  };
}