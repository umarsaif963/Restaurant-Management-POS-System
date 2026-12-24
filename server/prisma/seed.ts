import 'dotenv/config';
import { PrismaClient, StockUnit, UserRole, Permission as PrismaPermission } from '@prisma/client';
import { ALL_RESTAURANT_PERMISSIONS, ROLE_DEFAULT_PERMISSIONS } from '@restaurant/shared';
import bcrypt from 'bcryptjs';
import { fromCents, percentOf, toCents } from '../src/utils/money.js';
import { consumeIngredients } from '../src/services/inventory-consumption.service.js';
import { runWithScope } from '../src/config/tenant-context.js';

const prisma = new PrismaClient();
const BCRYPT_ROUNDS = 12;
const HASH = (password: string) => bcrypt.hash(password, BCRYPT_ROUNDS);

/**
 * The shared permission catalogue is a string union; Prisma models permissions
 * as an enum. This maps one onto the other so the seed can reuse the shared
 * defaults instead of duplicating them.
 */
const PRISMA_PERMISSION_BY_NAME = new Map<string, PrismaPermission>(
  (Object.values(PrismaPermission) as string[]).map((value) => [value, value as PrismaPermission]),
);

function toPrismaPermissions(permissions: readonly string[]): PrismaPermission[] {
  return permissions.map((permission) => {
    const prismaPermission = PRISMA_PERMISSION_BY_NAME.get(permission);
    if (!prismaPermission) throw new Error(`Unknown permission in seed data: ${permission}`);
    return prismaPermission;
  });
}

const PLATFORM_ADMIN = {
  name: 'Platform Operator',
  email: 'platform@restaurant.com',
  password: 'Platform@123',
  phone: '+1 555 010 0000',
  role: UserRole.SUPER_ADMIN,
} as const;

const USERS = [
  { name: 'System Administrator', email: 'admin@restaurant.com', password: 'Admin@123', phone: '+1 555 010 0001', role: UserRole.ADMIN },
  { name: 'Restaurant Manager', email: 'manager@restaurant.com', password: 'Manager@123', phone: '+1 555 010 0002', role: UserRole.MANAGER },
  { name: 'Head Cashier', email: 'cashier@restaurant.com', password: 'Cashier@123', phone: '+1 555 010 0003', role: UserRole.CASHIER },
  { name: 'Lead Waiter', email: 'waiter@restaurant.com', password: 'Waiter@123', phone: '+1 555 010 0004', role: UserRole.WAITER },
  { name: 'Kitchen Staff', email: 'kitchen@restaurant.com', password: 'Kitchen@123', phone: '+1 555 010 0005', role: UserRole.KITCHEN_STAFF },
] as const;

const CATEGORIES: { name: string; position: number; description: string }[] = [
  { name: 'Burgers', position: 1, description: 'Hand-pressed gourmet burgers' },
  { name: 'Pizza', position: 2, description: 'Stone-baked pizzas' },
  { name: 'Rice', position: 3, description: 'Wok-fired rice dishes' },
  { name: 'BBQ', position: 4, description: 'Smoky barbecue favorites' },
  { name: 'Drinks', position: 5, description: 'Refreshing beverages' },
  { name: 'Desserts', position: 6, description: 'Sweet endings' },
];

interface SeedVariation {
  name: string;
  priceAdjustment: string;
  isDefault?: boolean;
}

interface SeedAddOn {
  name: string;
  price: string;
}

interface SeedMenuItem {
  name: string;
  sku: string;
  price: string;
  description?: string;
  prepTimeMinutes?: number;
  taxRate: string;
  category: string;
  variations?: SeedVariation[];
  addOns?: SeedAddOn[];
}

const MENU_ITEMS: SeedMenuItem[] = [
  {
    name: 'Classic Cheeseburger',
    sku: 'BUR-001',
    price: '9.50',
    description: 'Beef patty, cheddar, lettuce, tomato, house sauce',
    prepTimeMinutes: 15,
    taxRate: '10',
    category: 'Burgers',
    variations: [
      { name: 'Single', priceAdjustment: '0', isDefault: true },
      { name: 'Double', priceAdjustment: '3.00' },
      { name: 'Triple', priceAdjustment: '5.00' },
    ],
    addOns: [
      { name: 'Extra Cheese', price: '1.00' },
      { name: 'Extra Patty', price: '3.00' },
      { name: 'Bacon', price: '1.50' },
    ],
  },
  {
    name: 'Smash Burger',
    sku: 'BUR-002',
    price: '10.50',
    description: 'Double-smashed patty, caramelized onion, special sauce',
    prepTimeMinutes: 12,
    taxRate: '10',
    category: 'Burgers',
  },
  {
    name: 'BBQ Bacon Burger',
    sku: 'BUR-003',
    price: '11.00',
    description: 'Beef patty, crispy bacon, BBQ sauce, crispy onions',
    prepTimeMinutes: 15,
    taxRate: '10',
    category: 'Burgers',
  },
  {
    name: 'Veggie Burger',
    sku: 'BUR-004',
    price: '8.50',
    description: 'Plant-based patty, avocado, sprouts, vegan mayo',
    prepTimeMinutes: 10,
    taxRate: '10',
    category: 'Burgers',
  },
  {
    name: 'Margherita Pizza',
    sku: 'PIZ-001',
    price: '12.00',
    description: 'San Marzano tomatoes, fresh mozzarella, basil',
    prepTimeMinutes: 20,
    taxRate: '10',
    category: 'Pizza',
    variations: [
      { name: '10 inch', priceAdjustment: '-2.00' },
      { name: '12 inch', priceAdjustment: '0', isDefault: true },
      { name: '14 inch', priceAdjustment: '4.00' },
    ],
  },
  {
    name: 'Pepperoni Pizza',
    sku: 'PIZ-002',
    price: '14.00',
    description: 'Double pepperoni, mozzarella, oregano',
    prepTimeMinutes: 20,
    taxRate: '10',
    category: 'Pizza',
  },
  {
    name: 'BBQ Chicken Pizza',
    sku: 'PIZ-003',
    price: '15.00',
    description: 'BBQ sauce, grilled chicken, red onion, cilantro',
    prepTimeMinutes: 22,
    taxRate: '10',
    category: 'Pizza',
  },
  {
    name: 'Four Cheese Pizza',
    sku: 'PIZ-004',
    price: '15.50',
    description: 'Mozzarella, gorgonzola, parmesan, ricotta',
    prepTimeMinutes: 20,
    taxRate: '10',
    category: 'Pizza',
  },
  {
    name: 'Chicken Fried Rice',
    sku: 'RIC-001',
    price: '8.00',
    description: 'Jasmine rice, chicken, egg, spring onion',
    prepTimeMinutes: 12,
    taxRate: '10',
    category: 'Rice',
  },
  {
    name: 'Vegetable Fried Rice',
    sku: 'RIC-002',
    price: '7.00',
    description: 'Mixed vegetables, egg, soy glaze',
    prepTimeMinutes: 10,
    taxRate: '10',
    category: 'Rice',
  },
  {
    name: 'Beef Fried Rice',
    sku: 'RIC-003',
    price: '9.00',
    description: 'Sliced beef, jasmine rice, bell pepper, chili',
    prepTimeMinutes: 14,
    taxRate: '10',
    category: 'Rice',
  },
  {
    name: 'BBQ Half Chicken',
    sku: 'BBQ-001',
    price: '13.00',
    description: 'Half chicken, house BBQ glaze, fries',
    prepTimeMinutes: 25,
    taxRate: '10',
    category: 'BBQ',
  },
  {
    name: 'Chicken Wings (6 pcs)',
    sku: 'BBQ-002',
    price: '7.50',
    description: 'Crispy wings tossed in BBQ or buffalo sauce',
    prepTimeMinutes: 18,
    taxRate: '10',
    category: 'BBQ',
  },
  {
    name: 'Lamb Skewers (3 pcs)',
    sku: 'BBQ-003',
    price: '10.00',
    description: 'Char-grilled lamb, smoked paprika, mint yogurt',
    prepTimeMinutes: 20,
    taxRate: '10',
    category: 'BBQ',
  },
  {
    name: 'Coca-Cola',
    sku: 'DRK-001',
    price: '2.50',
    description: 'Chilled 330ml can',
    prepTimeMinutes: 1,
    taxRate: '0',
    category: 'Drinks',
  },
  {
    name: 'Fresh Orange Juice',
    sku: 'DRK-002',
    price: '4.00',
    description: 'Squeezed to order, 300ml',
    prepTimeMinutes: 3,
    taxRate: '0',
    category: 'Drinks',
  },
  {
    name: 'Iced Tea',
    sku: 'DRK-003',
    price: '3.00',
    description: 'House-brewed, lemon',
    prepTimeMinutes: 2,
    taxRate: '0',
    category: 'Drinks',
  },
  {
    name: 'Sparkling Water',
    sku: 'DRK-004',
    price: '2.00',
    description: '500ml bottle',
    prepTimeMinutes: 1,
    taxRate: '0',
    category: 'Drinks',
  },
  {
    name: 'Chocolate Lava Cake',
    sku: 'DES-001',
    price: '6.00',
    description: 'Molten center, vanilla ice cream',
    prepTimeMinutes: 12,
    taxRate: '10',
    category: 'Desserts',
  },
  {
    name: 'Tiramisu',
    sku: 'DES-002',
    price: '5.50',
    description: 'Classic Italian, mascarpone, espresso',
    prepTimeMinutes: 5,
    taxRate: '10',
    category: 'Desserts',
  },
  {
    name: 'Vanilla Ice Cream',
    sku: 'DES-003',
    price: '3.50',
    description: 'Two scoops, wafer',
    prepTimeMinutes: 2,
    taxRate: '10',
    category: 'Desserts',
  },
];

const SECTIONS = [
  { name: 'Main Hall', position: 1, tables: [1, 2, 3, 4, 5, 6] },
  { name: 'Terrace', position: 2, tables: [7, 8] },
  { name: 'VIP Lounge', position: 3, tables: [9, 10] },
];

const CAPACITY_BY_TABLE: Record<number, number> = {
  1: 2, 2: 2, 3: 4, 4: 4, 5: 4, 6: 6, 7: 2, 8: 2, 9: 8, 10: 8,
};

/**
 * Demo statuses so the floor plan (module 4) shows variety. Only statuses that
 * a real record backs are listed here — an OCCUPIED table with no open order
 * reads as a stuck table on the floor plan. Table 4 is the table that actually
 * holds the open PENDING order (ORD000006); tables 2/5/6 are the ones completed
 * orders just left, and 9 is held by a PENDING reservation.
 */
const STATUS_BY_TABLE: Partial<Record<number, 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'CLEANING'>> = {
  7: 'CLEANING',
  9: 'RESERVED',
};

interface SeedCustomer {
  name: string;
  phone: string;
  email: string;
  address?: string;
  notes?: string;
  totalOrders?: number;
  totalSpending?: string;
}

const CUSTOMERS: SeedCustomer[] = [
  {
    name: 'Alice Johnson',
    phone: '+1 555 010 1001',
    email: 'alice.johnson@example.com',
    address: '12 Oak Avenue, Downtown',
    notes: 'Prefers window seats',
    totalOrders: 12,
    totalSpending: '248.50',
  },
  {
    name: 'Bob Martinez',
    phone: '+1 555 010 1002',
    email: 'bob.martinez@example.com',
    address: '34 Maple Road',
    notes: 'Allergic to peanuts',
    totalOrders: 7,
    totalSpending: '132.00',
  },
  {
    name: 'Carol Nguyen',
    phone: '+1 555 010 1003',
    email: 'carol.nguyen@example.com',
    totalOrders: 5,
    totalSpending: '96.00',
  },
  {
    name: 'David Kim',
    phone: '+1 555 010 1004',
    email: 'david.kim@example.com',
    address: '78 Cedar Lane',
    notes: 'Regular lunch customer',
    totalOrders: 18,
    totalSpending: '410.75',
  },
  {
    name: 'Emma Wilson',
    phone: '+1 555 010 1005',
    email: 'emma.wilson@example.com',
    totalOrders: 2,
    totalSpending: '38.75',
  },
];

interface SeedInventoryItem {
  name: string;
  sku: string;
  unit: StockUnit;
  quantity: string;
  minQuantity: string;
  costPrice: string;
  category: string;
}

const INVENTORY_ITEMS: SeedInventoryItem[] = [
  { name: 'Burger Buns', sku: 'ING-001', unit: StockUnit.PIECE, quantity: '240', minQuantity: '50', costPrice: '0.35', category: 'Bakery' },
  { name: 'Beef Patty', sku: 'ING-002', unit: StockUnit.PIECE, quantity: '120', minQuantity: '30', costPrice: '1.10', category: 'Meat' },
  { name: 'Cheese Slices', sku: 'ING-003', unit: StockUnit.PIECE, quantity: '180', minQuantity: '50', costPrice: '0.40', category: 'Dairy' },
  { name: 'Bacon Strips', sku: 'ING-004', unit: StockUnit.PIECE, quantity: '90', minQuantity: '20', costPrice: '0.55', category: 'Meat' },
  { name: 'Potato', sku: 'ING-005', unit: StockUnit.KG, quantity: '5', minQuantity: '10', costPrice: '0.90', category: 'Produce' },
  { name: 'Cooking Oil', sku: 'ING-006', unit: StockUnit.LITER, quantity: '32', minQuantity: '8', costPrice: '2.20', category: 'Pantry' },
  { name: 'Pizza Dough', sku: 'ING-007', unit: StockUnit.PIECE, quantity: '42', minQuantity: '10', costPrice: '1.20', category: 'Bakery' },
  { name: 'Mozzarella', sku: 'ING-008', unit: StockUnit.KG, quantity: '16', minQuantity: '5', costPrice: '6.50', category: 'Dairy' },
  { name: 'Tomato Sauce', sku: 'ING-009', unit: StockUnit.LITER, quantity: '22', minQuantity: '6', costPrice: '2.80', category: 'Pantry' },
  { name: 'Rice', sku: 'ING-010', unit: StockUnit.KG, quantity: '85', minQuantity: '20', costPrice: '1.10', category: 'Pantry' },
  { name: 'Chicken Breast', sku: 'ING-011', unit: StockUnit.KG, quantity: '42', minQuantity: '10', costPrice: '2.90', category: 'Meat' },
  { name: 'Cola Syrup', sku: 'ING-012', unit: StockUnit.LITER, quantity: '2', minQuantity: '4', costPrice: '4.50', category: 'Beverages' },
  { name: 'Oranges', sku: 'ING-013', unit: StockUnit.KG, quantity: '26', minQuantity: '8', costPrice: '1.30', category: 'Produce' },
  { name: 'Flour', sku: 'ING-014', unit: StockUnit.KG, quantity: '60', minQuantity: '15', costPrice: '0.80', category: 'Pantry' },
  { name: 'Vanilla Ice Cream', sku: 'ING-015', unit: StockUnit.LITER, quantity: '2', minQuantity: '3', costPrice: '3.60', category: 'Frozen' },
  { name: 'Cocoa Powder', sku: 'ING-016', unit: StockUnit.KG, quantity: '5', minQuantity: '2', costPrice: '8.00', category: 'Pantry' },
  { name: 'Espresso Beans', sku: 'ING-017', unit: StockUnit.KG, quantity: '1.5', minQuantity: '3', costPrice: '9.50', category: 'Beverages' },
  { name: 'Mascarpone', sku: 'ING-018', unit: StockUnit.KG, quantity: '0', minQuantity: '2', costPrice: '7.20', category: 'Dairy' },
  { name: 'BBQ Sauce', sku: 'ING-019', unit: StockUnit.LITER, quantity: '9', minQuantity: '3', costPrice: '3.10', category: 'Pantry' },
  { name: 'Lamb Leg', sku: 'ING-020', unit: StockUnit.KG, quantity: '4', minQuantity: '6', costPrice: '5.80', category: 'Meat' },
  { name: 'Eggs', sku: 'ING-021', unit: StockUnit.PIECE, quantity: '120', minQuantity: '40', costPrice: '0.15', category: 'Dairy' },
];

interface SeedRecipe {
  menuItemName: string;
  name: string;
  yield: number;
  ingredients: { itemName: string; quantity: string }[];
}

const SUPPLIERS = [
  { name: 'Fresh Farm Produce', company: 'Fresh Farm Ltd.', phone: '+1 555 010 8800', email: 'orders@freshfarm.example', address: '88 Farm Road, Rural', notes: 'Vegetables, fruit and dairy. Net-30 terms.' },
  { name: 'Meat & More', company: 'Meat & More Co.', phone: '+1 555 010 8810', email: 'sales@meatandmore.example', address: '110 Butcher Ave, Industrial Park', notes: 'Beef, poultry and pork. Call by 4pm for next-day delivery.' },
  { name: 'City Pantry Wholesale', company: 'City Pantry Inc.', phone: '+1 555 010 8820', email: 'accounts@citypantry.example', address: '5 Warehouse Blvd, Commerce District', notes: 'Dry goods, oils and beverages. Weekly standing order.' },
];

interface SeedReservation {
  customerName: string;
  customerEmail?: string | null;
  phone?: string | null;
  tableNumber?: number | null;
  guests: number;
  /** Relative offset in milliseconds from "now" — recomputed on every seed. */
  offsetMs: number;
  notes?: string | null;
  status: 'PENDING' | 'CONFIRMED' | 'SEATED' | 'COMPLETED' | 'CANCELLED';
}

const RESERVATIONS: SeedReservation[] = [
  {
    customerName: 'Alice Johnson',
    customerEmail: 'alice.johnson@example.com',
    tableNumber: 9,
    guests: 6,
    offsetMs: 25 * 60 * 60 * 1000,
    notes: 'Anniversary celebration — window table requested.',
    status: 'PENDING',
  },
  {
    customerName: 'David Kim',
    customerEmail: 'david.kim@example.com',
    tableNumber: 6,
    guests: 4,
    offsetMs: 17 * 60 * 60 * 1000,
    notes: 'Business lunch, prefers booth.',
    status: 'CONFIRMED',
  },
  {
    customerName: 'Emma Wilson',
    customerEmail: 'emma.wilson@example.com',
    phone: '+1 555 010 1005',
    tableNumber: 1,
    guests: 2,
    offsetMs: -30 * 60 * 1000,
    notes: 'Walk-in seated shortly after arrival.',
    status: 'SEATED',
  },
  {
    customerName: 'Bob Martinez',
    customerEmail: 'bob.martinez@example.com',
    tableNumber: 5,
    guests: 2,
    offsetMs: -2 * 24 * 60 * 60 * 1000,
    notes: 'Cancelled by phone — peanut allergy noted on profile.',
    status: 'CANCELLED',
  },
  {
    customerName: 'Anniversary Party',
    phone: '+1 555 010 9999',
    guests: 8,
    offsetMs: -3 * 24 * 60 * 60 * 1000,
    notes: 'Group booking, corkage arranged.',
    status: 'COMPLETED',
  },
];

interface SeedOrderLine {
  sku: string;
  quantity: number;
}

interface SeedOrderPayment {
  method: 'CASH' | 'CARD' | 'BANK_TRANSFER' | 'OTHER';
  amount: string;
  /** Offset in milliseconds from the order's createdAt. */
  atOffsetMs: number;
}

interface SeedOrder {
  orderNumber: string;
  orderType: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
  status: 'COMPLETED' | 'PENDING';
  /** createdAt = now + offsetMs (negative shifts into the past). */
  atOffsetMs: number;
  /** completedAt = createdAt + completedOffsetMs (COMPLETED orders only). */
  completedOffsetMs: number;
  tableNumber?: number;
  items: SeedOrderLine[];
  payments?: SeedOrderPayment[];
  notes?: string;
}

/**
 * Demo orders so Module 13 (dashboard & analytics) has history to report on.
 * Payments are explicit amounts that must sum to each order's grand total;
 * line/order totals are recomputed from the seeded menu/S settings below.
 */
const SEED_ORDERS: SeedOrder[] = [
  {
    orderNumber: 'ORD000001',
    orderType: 'DINE_IN',
    status: 'COMPLETED',
    atOffsetMs: -5 * 24 * 60 * 60 * 1000,
    completedOffsetMs: 60 * 60 * 1000,
    tableNumber: 2,
    items: [
      { sku: 'BUR-001', quantity: 2 },
      { sku: 'PIZ-001', quantity: 1 },
      { sku: 'DRK-002', quantity: 2 },
      { sku: 'DRK-001', quantity: 1 },
    ],
    payments: [{ method: 'CASH', amount: '46.68', atOffsetMs: 55 * 60 * 1000 }],
    notes: 'Lunch rush — table 2, regulars.',
  },
  {
    orderNumber: 'ORD000002',
    orderType: 'TAKEAWAY',
    status: 'COMPLETED',
    atOffsetMs: -3 * 24 * 60 * 60 * 1000,
    completedOffsetMs: 20 * 60 * 1000,
    items: [
      { sku: 'PIZ-002', quantity: 1 },
      { sku: 'PIZ-003', quantity: 1 },
      { sku: 'DRK-001', quantity: 2 },
    ],
    payments: [{ method: 'CARD', amount: '36.90', atOffsetMs: 18 * 60 * 1000 }],
    notes: 'Takeaway order collected.',
  },
  {
    orderNumber: 'ORD000003',
    orderType: 'DELIVERY',
    status: 'COMPLETED',
    atOffsetMs: -2 * 24 * 60 * 60 * 1000,
    completedOffsetMs: 15 * 60 * 1000,
    items: [
      { sku: 'RIC-001', quantity: 2 },
      { sku: 'BUR-002', quantity: 1 },
      { sku: 'BBQ-002', quantity: 1 },
      { sku: 'DRK-003', quantity: 2 },
    ],
    payments: [{ method: 'BANK_TRANSFER', amount: '43.40', atOffsetMs: 12 * 60 * 1000 }],
    notes: 'Delivery to downtown office block.',
  },
  {
    orderNumber: 'ORD000004',
    orderType: 'DINE_IN',
    status: 'COMPLETED',
    atOffsetMs: -1 * 24 * 60 * 60 * 1000,
    completedOffsetMs: 25 * 60 * 1000,
    tableNumber: 5,
    items: [
      { sku: 'BUR-003', quantity: 2 },
      { sku: 'DES-001', quantity: 2 },
      { sku: 'DRK-001', quantity: 2 },
      { sku: 'DRK-004', quantity: 1 },
    ],
    payments: [
      { method: 'CARD', amount: '20.00', atOffsetMs: 20 * 60 * 1000 },
      { method: 'CASH', amount: '26.45', atOffsetMs: 22 * 60 * 1000 },
    ],
    notes: 'Split payment — card then cash.',
  },
  {
    orderNumber: 'ORD000005',
    orderType: 'DINE_IN',
    status: 'COMPLETED',
    atOffsetMs: -35 * 60 * 1000,
    completedOffsetMs: 20 * 60 * 1000,
    tableNumber: 6,
    items: [
      { sku: 'BUR-004', quantity: 1 },
      { sku: 'PIZ-001', quantity: 1 },
      { sku: 'DRK-004', quantity: 1 },
    ],
    payments: [{ method: 'CARD', amount: '25.68', atOffsetMs: 18 * 60 * 1000 }],
    notes: 'Early lunch, seated by the window.',
  },
  {
    orderNumber: 'ORD000006',
    orderType: 'DINE_IN',
    status: 'PENDING',
    atOffsetMs: 0,
    completedOffsetMs: 0,
    tableNumber: 4,
    items: [
      { sku: 'BUR-002', quantity: 3 },
      { sku: 'DRK-001', quantity: 3 },
    ],
    notes: 'Open order — still dining.',
  },
];

const RECIPES: SeedRecipe[] = [
  {
    menuItemName: 'Classic Cheeseburger',
    name: 'Classic Cheeseburger',
    yield: 1,
    ingredients: [
      { itemName: 'Burger Buns', quantity: '1' },
      { itemName: 'Beef Patty', quantity: '1' },
      { itemName: 'Cheese Slices', quantity: '1' },
    ],
  },
  {
    menuItemName: 'BBQ Bacon Burger',
    name: 'BBQ Bacon Burger',
    yield: 1,
    ingredients: [
      { itemName: 'Burger Buns', quantity: '1' },
      { itemName: 'Beef Patty', quantity: '1' },
      { itemName: 'Cheese Slices', quantity: '1' },
      { itemName: 'Bacon Strips', quantity: '2' },
      { itemName: 'BBQ Sauce', quantity: '0.030' },
    ],
  },
  {
    menuItemName: 'Margherita Pizza',
    name: 'Margherita Pizza',
    yield: 1,
    ingredients: [
      { itemName: 'Pizza Dough', quantity: '1' },
      { itemName: 'Mozzarella', quantity: '0.120' },
      { itemName: 'Tomato Sauce', quantity: '0.150' },
    ],
  },
  {
    menuItemName: 'Pepperoni Pizza',
    name: 'Pepperoni Pizza',
    yield: 1,
    ingredients: [
      { itemName: 'Pizza Dough', quantity: '1' },
      { itemName: 'Mozzarella', quantity: '0.120' },
      { itemName: 'Tomato Sauce', quantity: '0.150' },
    ],
  },
  {
    menuItemName: 'Chicken Fried Rice',
    name: 'Chicken Fried Rice',
    yield: 1,
    ingredients: [
      { itemName: 'Rice', quantity: '0.250' },
      { itemName: 'Chicken Breast', quantity: '0.150' },
      { itemName: 'Eggs', quantity: '1' },
      { itemName: 'Cooking Oil', quantity: '0.020' },
    ],
  },
  {
    menuItemName: 'Chocolate Lava Cake',
    name: 'Chocolate Lava Cake',
    yield: 4,
    ingredients: [
      { itemName: 'Flour', quantity: '0.300' },
      { itemName: 'Cocoa Powder', quantity: '0.120' },
      { itemName: 'Eggs', quantity: '4' },
    ],
  },
  {
    menuItemName: 'Fresh Orange Juice',
    name: 'Fresh Orange Juice',
    yield: 1,
    ingredients: [{ itemName: 'Oranges', quantity: '0.300' }],
  },
];

async function clearDatabase(): Promise<void> {
  await prisma.$transaction([
    prisma.payment.deleteMany(),
    prisma.kitchenOrderItem.deleteMany(),
    prisma.kitchenOrder.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.reservation.deleteMany(),
    prisma.purchaseItem.deleteMany(),
    prisma.purchase.deleteMany(),
    prisma.inventoryTransaction.deleteMany(),
    prisma.recipeIngredient.deleteMany(),
    prisma.recipe.deleteMany(),
    prisma.inventoryItem.deleteMany(),
    prisma.supplier.deleteMany(),
    prisma.addOn.deleteMany(),
    prisma.menuItemVariation.deleteMany(),
    prisma.menuItem.deleteMany(),
    prisma.menuCategory.deleteMany(),
    prisma.customer.deleteMany(),
    prisma.restaurantTable.deleteMany(),
    prisma.tableSection.deleteMany(),
    prisma.session.deleteMany(),
    prisma.passwordResetToken.deleteMany(),
    prisma.user.deleteMany(),
    prisma.role.deleteMany(),
    prisma.restaurantSettings.deleteMany(),
    prisma.restaurant.deleteMany(),
  ]);
}

async function main(): Promise<void> {
  // eslint-disable-next-line no-console
  console.log('Seeding started...');
  await clearDatabase();

  const restaurant = await prisma.restaurant.create({
    data: {
      name: 'Bella Vista Restaurant',
      slug: 'bella-vista',
      address: '123 Main Street, Downtown',
      phone: '+1 555 010 2200',
      email: 'hello@bellavista.example',
      currency: 'USD',
      taxPercentage: '10',
      serviceChargePct: '5',
      isActive: true,
      status: 'ACTIVE',
      plan: 'PROFESSIONAL',
      settings: {
        create: {
          taxPercentage: '10',
          serviceChargePct: '5',
          currency: 'USD',
          receiptHeader: 'Bella Vista Restaurant\nThank you for dining with us!',
          receiptFooter: 'Visit us again!',
          orderNumberPrefix: 'ORD',
          orderNumberStart: 1,
          timezone: 'Asia/Karachi',
          dateFormat: 'DD/MM/YYYY',
          timeFormat: '12h',
          openingHours: {
            monday: '10:00 - 23:00',
            tuesday: '10:00 - 23:00',
            wednesday: '10:00 - 23:00',
            thursday: '10:00 - 23:00',
            friday: '10:00 - 00:00',
            saturday: '10:00 - 00:00',
            sunday: '11:00 - 22:00',
          },
        },
      },
    },
  });

  const restaurantId = restaurant.id;

  // The platform operator lives outside every restaurant: no restaurantId, so
  // the tenant scope never applies to it and it can only reach the platform
  // endpoints.
  const platformAdmin = await prisma.user.create({
    data: {
      name: PLATFORM_ADMIN.name,
      email: PLATFORM_ADMIN.email,
      password: await HASH(PLATFORM_ADMIN.password),
      phone: PLATFORM_ADMIN.phone,
      role: PLATFORM_ADMIN.role,
      restaurantId: null,
    },
  });

  const userIdsByEmail = new Map<string, string>();
  await Promise.all(
    USERS.map(async (u) => {
      const created = await prisma.user.create({
        data: {
          name: u.name,
          email: u.email,
          password: await HASH(u.password),
          phone: u.phone,
          role: u.role,
          restaurantId,
        },
      });
      userIdsByEmail.set(u.email, created.id);
      return created;
    }),
  );

  // The restaurant owner is the seeded ADMIN.
  const adminUserId = userIdsByEmail.get('admin@restaurant.com');
  if (!adminUserId) throw new Error('Seed admin user was not created');
  await prisma.restaurant.update({
    where: { id: restaurantId },
    data: { ownerId: adminUserId },
  });

  // Built-in job functions are code-defined, but they are also materialised as
  // `isSystem` role rows so the roles screen can show them. Their permission
  // lists mirror ROLE_DEFAULT_PERMISSIONS exactly.
  const builtInRoles: { name: string; slug: string; description: string; permissions: PrismaPermission[] }[] = [
    {
      name: 'Owner / Administrator',
      slug: 'admin',
      description: 'Full control over the restaurant workspace.',
      permissions: toPrismaPermissions(ALL_RESTAURANT_PERMISSIONS),
    },
    {
      name: 'Manager',
      slug: 'manager',
      description: 'Runs the floor: orders, menu, reports and stock movements.',
      permissions: toPrismaPermissions(ROLE_DEFAULT_PERMISSIONS.MANAGER),
    },
    {
      name: 'Cashier',
      slug: 'cashier',
      description: 'Takes orders and payments at the register.',
      permissions: toPrismaPermissions(ROLE_DEFAULT_PERMISSIONS.CASHIER),
    },
    {
      name: 'Waiter',
      slug: 'waiter',
      description: 'Serves tables and manages reservations.',
      permissions: toPrismaPermissions(ROLE_DEFAULT_PERMISSIONS.WAITER),
    },
    {
      name: 'Kitchen Staff',
      slug: 'kitchen-staff',
      description: 'Prepares dishes and manages kitchen tickets.',
      permissions: toPrismaPermissions(ROLE_DEFAULT_PERMISSIONS.KITCHEN_STAFF),
    },
  ];

  const roleIdBySlug = new Map<string, string>();
  for (const role of builtInRoles) {
    const created = await prisma.role.create({
      data: {
        restaurantId,
        name: role.name,
        slug: role.slug,
        description: role.description,
        permissions: role.permissions,
        isSystem: true,
      },
    });
    roleIdBySlug.set(role.slug, created.id);
  }

  // Attach the matching built-in role row to each seeded employee. The row's
  // permission list is identical to the code default for that job function, so
  // the effective permissions do not change - but the roles screen now shows
  // real member counts.
  const builtInRoleSlugByUserRole: Record<string, string> = {
    ADMIN: 'admin',
    MANAGER: 'manager',
    CASHIER: 'cashier',
    WAITER: 'waiter',
    KITCHEN_STAFF: 'kitchen-staff',
  };
  for (const u of USERS) {
    const userId = userIdsByEmail.get(u.email);
    const roleId = roleIdBySlug.get(builtInRoleSlugByUserRole[u.role] ?? '');
    if (!userId || !roleId) continue;
    await prisma.user.update({ where: { id: userId }, data: { roleId } });
  }

  // A custom role proves the "exact permission set" path works end to end: the
  // employee below resolves to this list instead of the built-in defaults.
  const shiftLeadRole = await prisma.role.create({
    data: {
      restaurantId,
      name: 'Shift Lead',
      slug: 'shift-lead',
      description: 'Cashier duties plus inventory movements and audit visibility.',
      permissions: toPrismaPermissions([
        ...ROLE_DEFAULT_PERMISSIONS.CASHIER,
        'INVENTORY_READ',
        'INVENTORY_TRANSACT',
        'AUDIT_LOGS_VIEW',
      ]),
      isSystem: false,
    },
  });

  await prisma.user.create({
    data: {
      name: 'Shift Lead',
      email: 'shiftlead@restaurant.com',
      password: await HASH('ShiftLead@123'),
      phone: '+1 555 010 0006',
      role: UserRole.CASHIER,
      restaurantId,
      roleId: shiftLeadRole.id,
    },
  });

  const sections = await Promise.all(
    SECTIONS.map((section) =>
      prisma.tableSection.create({
        data: { restaurantId, name: section.name, position: section.position },
      }),
    ),
  );

  for (const section of SECTIONS) {
    const sectionRecord = sections.find((s) => s.name === section.name);
    if (!sectionRecord) continue;
    for (const tableNumber of section.tables) {
      await prisma.restaurantTable.create({
        data: {
          restaurantId,
          tableNumber,
          name: `Table ${String(tableNumber).padStart(2, '0')}`,
          capacity: CAPACITY_BY_TABLE[tableNumber] ?? 4,
          sectionId: sectionRecord.id,
          status: STATUS_BY_TABLE[tableNumber] ?? 'AVAILABLE',
        },
      });
    }
  }

  await Promise.all(
    CUSTOMERS.map((customer) =>
      prisma.customer.create({
        data: {
          restaurantId,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          address: customer.address ?? null,
          notes: customer.notes ?? null,
          totalOrders: customer.totalOrders ?? 0,
          totalSpending: customer.totalSpending ?? '0',
        },
      }),
    ),
  );

  const adminUser = await prisma.user.findFirst({
    where: { email: 'admin@restaurant.com', restaurantId },
    select: { id: true },
  });
  const customersByEmail = await prisma.customer.findMany({
    where: { restaurantId },
    select: { id: true, email: true },
  });
  const customerIdByEmail = new Map(customersByEmail.map((customer) => [customer.email, customer.id]));
  const tableIdByNumber = new Map(
    (await prisma.restaurantTable.findMany({ where: { restaurantId }, select: { id: true, tableNumber: true } }))
      .map((table) => [table.tableNumber, table.id]),
  );

  for (const reservation of RESERVATIONS) {
    await prisma.reservation.create({
      data: {
        restaurantId,
        customerName: reservation.customerName,
        phone: reservation.phone ?? null,
        customerId: reservation.customerEmail ? (customerIdByEmail.get(reservation.customerEmail) ?? null) : null,
        tableId: reservation.tableNumber != null ? (tableIdByNumber.get(reservation.tableNumber) ?? null) : null,
        guests: reservation.guests,
        date: new Date(Date.now() + reservation.offsetMs),
        notes: reservation.notes ?? null,
        status: reservation.status,
        createdById: adminUser?.id ?? null,
      },
    });
  }

  const categoryRecords = new Map<string, string>();
  for (const category of CATEGORIES) {
    const record = await prisma.menuCategory.create({
      data: {
        restaurantId,
        name: category.name,
        position: category.position,
        description: category.description,
      },
    });
    categoryRecords.set(category.name, record.id);
  }

  for (const item of MENU_ITEMS) {
    const categoryId = categoryRecords.get(item.category);
    if (!categoryId) throw new Error(`Unknown category for ${item.name}: ${item.category}`);

    await prisma.menuItem.create({
      data: {
        restaurantId,
        name: item.name,
        sku: item.sku,
        price: item.price,
        description: item.description,
        preparationTime: item.prepTimeMinutes,
        taxRate: item.taxRate,
        categoryId,
        variations: item.variations
          ? {
              create: item.variations.map((v) => ({
                restaurantId,
                name: v.name,
                priceAdjustment: v.priceAdjustment,
                isDefault: v.isDefault ?? false,
              })),
            }
          : undefined,
        addOns: item.addOns
          ? { create: item.addOns.map((a) => ({ restaurantId, name: a.name, price: a.price })) }
          : undefined,
      },
    });
  }

  await Promise.all(
    INVENTORY_ITEMS.map((item) =>
      prisma.inventoryItem.create({
        data: {
          restaurantId,
          name: item.name,
          sku: item.sku,
          unit: item.unit,
          quantity: item.quantity,
          minQuantity: item.minQuantity,
          costPrice: item.costPrice,
          category: item.category,
        },
      }),
    ),
  );

  const inventoryByName = await prisma.inventoryItem.findMany({
    where: { restaurantId },
    select: { id: true, name: true },
  });
  const inventoryIdByName = new Map(inventoryByName.map((item) => [item.name, item.id]));

  await Promise.all(
    SUPPLIERS.map((supplier) =>
      prisma.supplier.create({
        data: {
          restaurantId,
          name: supplier.name,
          company: supplier.company,
          phone: supplier.phone,
          email: supplier.email,
          address: supplier.address,
          notes: supplier.notes,
        },
      }),
    ),
  );
  for (const recipe of RECIPES) {
    const menuItem = await prisma.menuItem.findFirst({
      where: { restaurantId, name: recipe.menuItemName },
      select: { id: true },
    });
    if (!menuItem) throw new Error(`Unknown menu item for recipe: ${recipe.menuItemName}`);
    await prisma.recipe.create({
      data: {
        restaurantId,
        menuItemId: menuItem.id,
        name: recipe.name,
        yield: recipe.yield,
        ingredients: {
          create: recipe.ingredients.map((ingredient) => {
            const id = inventoryIdByName.get(ingredient.itemName);
            if (!id) throw new Error(`Unknown ingredient for recipe: ${recipe.name} -> ${ingredient.itemName}`);
            return { restaurantId, inventoryItemId: id, quantity: ingredient.quantity };
          }),
        },
      },
    });
  }

  // ---- Demo orders for the dashboard & analytics (Module 13) ----------------
  const settings = await prisma.restaurantSettings.findUnique({ where: { restaurantId } });
  if (!settings) throw new Error('Settings missing — cannot seed demo orders');
  const orderUser = adminUser ?? (await prisma.user.findFirst({
    where: { email: 'admin@restaurant.com', restaurantId },
    select: { id: true },
  }));
  if (!orderUser) throw new Error('Admin user missing — cannot seed demo orders');

  const demoSkus = [...new Set(SEED_ORDERS.flatMap((order) => order.items.map((line) => line.sku)))];
  const demoMenuItems = await prisma.menuItem.findMany({
    where: { restaurantId, sku: { in: demoSkus } },
    select: { id: true, sku: true, name: true, price: true, taxRate: true },
  });
  const menuBySku = new Map(demoMenuItems.map((item) => [item.sku, item]));

  for (const order of SEED_ORDERS) {
    const createdAt = new Date(Date.now() + order.atOffsetMs);
    let subtotalCents = 0;
    let taxCents = 0;
    const lines = order.items.map((line) => {
      const menu = menuBySku.get(line.sku);
      if (!menu) throw new Error(`Unknown SKU in demo order ${order.orderNumber}: ${line.sku}`);
      const unitPriceCents = toCents(menu.price);
      const lineTotalCents = unitPriceCents * line.quantity;
      subtotalCents += lineTotalCents;
      const lineTaxCents = percentOf(lineTotalCents, menu.taxRate);
      taxCents += lineTaxCents;
      return {
        menuItemId: menu.id,
        name: menu.name,
        quantity: line.quantity,
        unitPrice: fromCents(unitPriceCents),
        lineTotal: fromCents(lineTotalCents),
        taxAmount: fromCents(lineTaxCents),
        discountAmount: '0',
      };
    });

    const serviceChargeCents = order.orderType === 'DINE_IN' ? percentOf(subtotalCents, settings.serviceChargePct) : 0;
    const grandTotalCents = subtotalCents + taxCents + serviceChargeCents;
    const paymentTotalCents = (order.payments ?? []).reduce((sum, payment) => sum + toCents(payment.amount), 0);
    if (order.status === 'COMPLETED' && paymentTotalCents !== grandTotalCents) {
      throw new Error(`Demo order ${order.orderNumber} payments (${paymentTotalCents}) do not match grand total (${grandTotalCents})`);
    }

    const record = await prisma.order.create({
      data: {
        restaurantId,
        orderNumber: order.orderNumber,
        orderType: order.orderType,
        status: order.status,
        paymentStatus: order.payments ? 'PAID' : 'UNPAID',
        userId: orderUser.id,
        tableId: order.tableNumber != null ? (tableIdByNumber.get(order.tableNumber) ?? null) : null,
        subtotal: fromCents(subtotalCents),
        itemDiscountTotal: '0',
        discountAmount: '0',
        taxAmount: fromCents(taxCents),
        serviceChargeAmount: fromCents(serviceChargeCents),
        grandTotal: fromCents(grandTotalCents),
        totalPaid: fromCents(paymentTotalCents),
        balanceDue: fromCents(grandTotalCents - paymentTotalCents),
        notes: order.notes ?? null,
        completedAt: order.status === 'COMPLETED' ? new Date(createdAt.getTime() + order.completedOffsetMs) : null,
        createdAt,
        items: { create: lines.map((line) => ({ restaurantId, ...line })) },
      },
    });

    for (const payment of order.payments ?? []) {
      await prisma.payment.create({
        data: {
          restaurantId,
          orderId: record.id,
          amount: payment.amount,
          method: payment.method,
          receivedById: orderUser.id,
          paidAt: new Date(createdAt.getTime() + payment.atOffsetMs),
        },
      });
    }

    // Completed demo orders consumed their recipe ingredients in production.
    // Orders are written straight to Prisma here, so the service hook that
    // normally does this never runs — invoke it explicitly so the seeded
    // ledger and stock levels match what real orders would have produced.
    // The root client is passed straight in: PrismaClient satisfies
    // TransactionClient, and the pooler's proxy drops long-lived interactive
    // transactions (P2028), which the seed is far too slow to avoid.
    //
    // The consumption path reads the tenant from the request scope, so the
    // whole order loop runs inside a tenant scope.
    if (order.status === 'COMPLETED') {
      await runWithScope({ kind: 'tenant', restaurantId }, () =>
        consumeIngredients(prisma, {
          orderId: record.id,
          userId: orderUser.id,
          lines: order.items.map((line) => ({
            menuItemId: menuBySku.get(line.sku)!.id,
            quantity: line.quantity,
          })),
          note: `Consumed by ${order.orderNumber}`,
        }),
      );
      // consumeIngredients stamps the ledger rows with "now". Re-date them to
      // the order's completion time so the 14-day reorder-suggestion window
      // and the per-item consumption rates reflect the seeded history.
      await prisma.inventoryTransaction.updateMany({
        where: { restaurantId, referenceIds: record.id, type: 'SALE' },
        data: { createdAt: new Date(createdAt.getTime() + order.completedOffsetMs) },
      });
    }
  }

  // ---- Seed audit trail (Module 14) ----------------------------------------
  const managerUser = await prisma.user.findFirst({
    where: { email: 'manager@restaurant.com', restaurantId },
    select: { id: true },
  });
  const seedAudit: {
    action: string;
    entity: string;
    entityId?: string;
    userId?: string | null;
    method: string;
    path: string;
    offsetHours: number;
    status: number;
  }[] = [
    { action: 'auth.login', entity: 'auth', userId: adminUser?.id, method: 'POST', path: '/api/v1/auth/login', offsetHours: -14 * 24, status: 200 },
    { action: 'user.create', entity: 'user', userId: adminUser?.id, method: 'POST', path: '/api/v1/employees', offsetHours: -13 * 24, status: 201 },
    { action: 'menu.create', entity: 'menu', userId: adminUser?.id, method: 'POST', path: '/api/v1/menu-items', offsetHours: -12 * 24, status: 201 },
    { action: 'auth.login', entity: 'auth', userId: managerUser?.id, method: 'POST', path: '/api/v1/auth/login', offsetHours: -3 * 24, status: 200 },
    { action: 'order.create', entity: 'order', entityId: 'ORD000001', userId: managerUser?.id, method: 'POST', path: '/api/v1/orders', offsetHours: -5 * 24, status: 201 },
    { action: 'order.complete', entity: 'order', entityId: 'ORD000001', userId: managerUser?.id, method: 'POST', path: '/api/v1/orders/ORD000001/status', offsetHours: -5 * 24 + 1, status: 200 },
    { action: 'order.create', entity: 'order', entityId: 'ORD000002', userId: managerUser?.id, method: 'POST', path: '/api/v1/orders', offsetHours: -3 * 24, status: 201 },
    { action: 'payment.create', entity: 'payment', entityId: 'ORD000002', userId: managerUser?.id, method: 'POST', path: '/api/v1/orders/ORD000002/payments', offsetHours: -3 * 24 + 2, status: 201 },
    { action: 'inventory.update', entity: 'inventory', userId: adminUser?.id, method: 'PATCH', path: '/api/v1/inventory', offsetHours: -2 * 24, status: 200 },
    { action: 'purchase.receive', entity: 'purchase', userId: adminUser?.id, method: 'POST', path: '/api/v1/purchases', offsetHours: -24, status: 200 },
    { action: 'settings.update', entity: 'settings', userId: adminUser?.id, method: 'PATCH', path: '/api/v1/settings', offsetHours: -12, status: 200 },
    { action: 'auth.logout', entity: 'auth', userId: managerUser?.id, method: 'POST', path: '/api/v1/auth/logout', offsetHours: -1, status: 200 },
  ];
  const seedAuditStart = Date.now();
  for (const entry of seedAudit) {
    await prisma.auditLog.create({
      data: {
        restaurantId,
        userId: entry.userId ?? null,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        ip: '127.0.0.1',
        metadata: {
          method: entry.method,
          path: entry.path,
          status: entry.status,
          durationMs: 12,
          userAgent: 'seed-script',
        },
        createdAt: new Date(seedAuditStart + entry.offsetHours * 3_600_000),
      },
    });
  }

  // Re-assert floor-plan statuses (direct order creation skips service
  // side-effects). Occupied is derived from the orders that are actually open
  // so a table can never be shown occupied with nothing seated on it; a table
  // an order just left is CLEANING; RESERVED comes from a held table.
  const openOrderTables = await prisma.order.findMany({
    where: { restaurantId, status: { notIn: ['COMPLETED', 'CANCELLED'] }, tableId: { not: null } },
    select: { tableId: true },
  });
  const openTableIds = new Set(openOrderTables.map((order) => order.tableId));

  const completedOrderTables = await prisma.order.findMany({
    where: { restaurantId, status: 'COMPLETED', tableId: { not: null } },
    orderBy: { completedAt: 'desc' },
    select: { tableId: true },
  });
  const recentlyCompletedTableIds = new Set(completedOrderTables.map((order) => order.tableId));

  const reservedTableIds = new Set(
    (
      await prisma.reservation.findMany({
        where: { restaurantId, status: { in: ['PENDING', 'CONFIRMED'] }, tableId: { not: null } },
        select: { tableId: true },
      })
    ).map((reservation) => reservation.tableId),
  );

  const tableRecords = await prisma.restaurantTable.findMany({
    where: { restaurantId },
    select: { id: true, tableNumber: true },
  });
  for (const table of tableRecords) {
    const status = openTableIds.has(table.id)
      ? 'OCCUPIED'
      : reservedTableIds.has(table.id)
        ? 'RESERVED'
        : recentlyCompletedTableIds.has(table.id)
          ? 'CLEANING'
          : (STATUS_BY_TABLE[table.tableNumber] ?? 'AVAILABLE');
    await prisma.restaurantTable.update({ where: { id: table.id }, data: { status } });
  }

  const counts = await prisma.$transaction([
    prisma.user.count(),
    prisma.role.count(),
    prisma.menuCategory.count(),
    prisma.menuItem.count(),
    prisma.menuItemVariation.count(),
    prisma.addOn.count(),
    prisma.restaurantTable.count(),
    prisma.tableSection.count(),
    prisma.inventoryItem.count(),
    prisma.customer.count(),
    prisma.recipe.count(),
    prisma.recipeIngredient.count(),
    prisma.supplier.count(),
    prisma.reservation.count(),
    prisma.order.count(),
    prisma.orderItem.count(),
    prisma.payment.count(),
    prisma.auditLog.count(),
  ]);

  // eslint-disable-next-line no-console
  console.log('Seeding completed:');
  // eslint-disable-next-line no-console
  console.log(`  restaurant: ${restaurant.name} (${restaurant.slug}, ${restaurant.plan})`);
  // eslint-disable-next-line no-console
  console.log(`  platform admin: ${platformAdmin.email}`);
  // eslint-disable-next-line no-console
  console.log(`  users: ${counts[0]}, roles: ${counts[1]}, categories: ${counts[2]}, menu items: ${counts[3]}, variations: ${counts[4]}, add-ons: ${counts[5]}`);
  // eslint-disable-next-line no-console
  console.log(`  tables: ${counts[6]}, sections: ${counts[7]}, inventory items: ${counts[8]}, customers: ${counts[9]}`);
  // eslint-disable-next-line no-console
  console.log(`  recipes: ${counts[10]}, recipe ingredients: ${counts[11]}, suppliers: ${counts[12]}, reservations: ${counts[13]}`);
  // eslint-disable-next-line no-console
  console.log(`  orders: ${counts[14]}, order items: ${counts[15]}, payments: ${counts[16]}`);
  // eslint-disable-next-line no-console
  console.log(`  audit logs: ${counts[17]}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    // eslint-disable-next-line no-console
    console.error('Seeding failed:', error);
    await prisma.$disconnect();
    process.exit(1);
  });