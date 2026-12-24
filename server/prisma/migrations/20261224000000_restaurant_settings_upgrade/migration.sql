-- Extend per-restaurant settings with General, Tax & Pricing, Orders and
-- Receipts preferences. Existing rows keep their current behaviour through
-- the defaults chosen here. Existing orders, items and payments are untouched.
ALTER TABLE "RestaurantSettings"
  ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'UTC',
  ADD COLUMN "dateFormat" TEXT NOT NULL DEFAULT 'MM/DD/YYYY',
  ADD COLUMN "timeFormat" TEXT NOT NULL DEFAULT '12h',
  ADD COLUMN "taxEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "taxInclusive" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "serviceChargeEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "serviceChargeDineIn" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "serviceChargeTakeaway" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "serviceChargeDelivery" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "orderTypeDineIn" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "orderTypeTakeaway" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "orderTypeDelivery" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "defaultOrderType" "OrderType" NOT NULL DEFAULT 'DINE_IN',
  ADD COLUMN "cancellationEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "cancellationPolicy" TEXT NOT NULL DEFAULT 'PERMISSION',
  ADD COLUMN "discountEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "maxDiscountPercent" DECIMAL(5,2),
  ADD COLUMN "showLogoOnReceipt" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "showCustomerOnReceipt" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "showOrderNumberOnReceipt" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "receiptPaperSize" TEXT NOT NULL DEFAULT '80mm',
  ADD COLUMN "autoPrintReceipt" BOOLEAN NOT NULL DEFAULT true;
