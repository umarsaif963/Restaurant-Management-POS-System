-- Widen monetary columns from 2 to 3 decimal places so currencies with three
-- minor-unit decimals (KWD, BHD, OMR, ...) are stored without rounding.
-- Existing values keep their numeric value (12.34 becomes 12.340); no data is
-- rewritten or converted. Percentages/tax rates stay DECIMAL(5, 2).

ALTER TABLE "Customer" ALTER COLUMN "totalSpending" TYPE DECIMAL(14, 3);
ALTER TABLE "MenuItem" ALTER COLUMN "price" TYPE DECIMAL(14, 3);
ALTER TABLE "MenuItemVariation" ALTER COLUMN "priceAdjustment" TYPE DECIMAL(14, 3);
ALTER TABLE "AddOn" ALTER COLUMN "price" TYPE DECIMAL(14, 3);
ALTER TABLE "Order" ALTER COLUMN "subtotal" TYPE DECIMAL(14, 3);
ALTER TABLE "Order" ALTER COLUMN "itemDiscountTotal" TYPE DECIMAL(14, 3);
ALTER TABLE "Order" ALTER COLUMN "discountAmount" TYPE DECIMAL(14, 3);
ALTER TABLE "Order" ALTER COLUMN "taxAmount" TYPE DECIMAL(14, 3);
ALTER TABLE "Order" ALTER COLUMN "serviceChargeAmount" TYPE DECIMAL(14, 3);
ALTER TABLE "Order" ALTER COLUMN "grandTotal" TYPE DECIMAL(14, 3);
ALTER TABLE "Order" ALTER COLUMN "totalPaid" TYPE DECIMAL(14, 3);
ALTER TABLE "Order" ALTER COLUMN "balanceDue" TYPE DECIMAL(14, 3);
ALTER TABLE "OrderItem" ALTER COLUMN "unitPrice" TYPE DECIMAL(14, 3);
ALTER TABLE "OrderItem" ALTER COLUMN "lineTotal" TYPE DECIMAL(14, 3);
ALTER TABLE "OrderItem" ALTER COLUMN "discountAmount" TYPE DECIMAL(14, 3);
ALTER TABLE "OrderItem" ALTER COLUMN "taxAmount" TYPE DECIMAL(14, 3);
ALTER TABLE "Payment" ALTER COLUMN "amount" TYPE DECIMAL(14, 3);
ALTER TABLE "Payment" ALTER COLUMN "changeDue" TYPE DECIMAL(14, 3);
ALTER TABLE "InventoryItem" ALTER COLUMN "costPrice" TYPE DECIMAL(14, 3);
ALTER TABLE "InventoryTransaction" ALTER COLUMN "unitCost" TYPE DECIMAL(14, 3);
ALTER TABLE "Purchase" ALTER COLUMN "totalAmount" TYPE DECIMAL(14, 3);
ALTER TABLE "PurchaseItem" ALTER COLUMN "unitCost" TYPE DECIMAL(14, 3);
ALTER TABLE "PurchaseItem" ALTER COLUMN "amount" TYPE DECIMAL(14, 3);
