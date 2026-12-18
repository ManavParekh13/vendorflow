// Development demo seed. Insert-only: never updates, drops or deletes. See docs/seed.md.
// Usage: npm run seed -- --confirm
import mongoose from 'mongoose';
import { z } from 'zod';
import { User, Vendor, Product } from '../src/models/index.js';
import { hashPassword } from '../src/utils/password.js';
import { passwordSchema } from '../src/validators/password.js';

const envSchema = z.object({
  MONGODB_URI: z.string().min(1),
  SEED_DB_NAME: z.string().regex(/^[A-Za-z0-9_-]{1,63}$/, 'must be a database name'),
  SEED_ADMIN_PASSWORD: passwordSchema,
  SEED_OFFICER_PASSWORD: passwordSchema,
  SEED_OFFICER2_PASSWORD: passwordSchema,
  SEED_APPROVER_PASSWORD: passwordSchema,
});

// Synthetic data only (D-06). `.example` is a reserved TLD, so no real mailbox can match.
const ADMIN_EMAIL = 'admin@vendorflow.example';
const users = [
  ['Asha Menon', ADMIN_EMAIL, 'ADMIN', 'SEED_ADMIN_PASSWORD'],
  ['Omar Shaikh', 'officer@vendorflow.example', 'PROCUREMENT_OFFICER', 'SEED_OFFICER_PASSWORD'],
  ['Priya Nair', 'officer2@vendorflow.example', 'PROCUREMENT_OFFICER', 'SEED_OFFICER2_PASSWORD'],
  ['Arjun Rao', 'approver@vendorflow.example', 'APPROVER', 'SEED_APPROVER_PASSWORD'],
];

// [vendorCode, name, companyName, category, city, state, postalCode, status]
const vendors = [
  [
    'VEN-001',
    'Northwind Office Supplies',
    'Northwind Supplies Pvt Ltd',
    'Office Supplies',
    'Mumbai',
    'Maharashtra',
    '400001',
    'ACTIVE',
  ],
  [
    'VEN-002',
    'Bluepeak Electronics',
    'Bluepeak Electronics LLP',
    'IT Hardware',
    'Bengaluru',
    'Karnataka',
    '560001',
    'ACTIVE',
  ],
  [
    'VEN-003',
    'Greenleaf Packaging',
    'Greenleaf Packaging Co',
    'Packaging',
    'Ahmedabad',
    'Gujarat',
    '380001',
    'ACTIVE',
  ],
  [
    'VEN-004',
    'Ironclad Tools',
    'Ironclad Tools Pvt Ltd',
    'Tools and Hardware',
    'Pune',
    'Maharashtra',
    '411001',
    'ACTIVE',
  ],
  [
    'VEN-005',
    'Shieldline Safety',
    'Shieldline Safety Equipment Pvt Ltd',
    'Safety Equipment',
    'Chennai',
    'Tamil Nadu',
    '600001',
    'ACTIVE',
  ],
  [
    'VEN-006',
    'Sparkle Facility Supplies',
    'Sparkle Facility Services LLP',
    'Cleaning and Janitorial',
    'Hyderabad',
    'Telangana',
    '500001',
    'ACTIVE',
  ],
  [
    'VEN-007',
    'Kaveri Furniture Works',
    'Kaveri Furniture Works Pvt Ltd',
    'Furniture',
    'Kochi',
    'Kerala',
    '682001',
    'ACTIVE',
  ],
  [
    'VEN-008',
    'Oldtown Traders',
    'Oldtown Traders',
    'Pantry Supplies',
    'New Delhi',
    'Delhi',
    '110001',
    'ARCHIVED',
  ],
].map(([vendorCode, name, companyName, category, city, state, postalCode, status], i) => ({
  vendorCode,
  name,
  companyName,
  category,
  status,
  email: `orders@vendor${i + 1}.example`,
  phone: `+91 90000 1000${i + 1}`,
  address: {
    line1: `${12 + i} Industrial Estate Road`,
    ...(i % 2 === 0 && { line2: `Unit ${i + 3}` }),
    city,
    state,
    postalCode,
    country: 'India',
  },
}));

// [sku, name, vendorCode, category, unit, unitPricePaise, taxRateBps, stock, reorderLevel, isActive]
const products = [
  [
    'PAP-A4-500',
    'A4 Copier Paper 75 gsm (500 sheets)',
    'VEN-001',
    'Stationery',
    'ream',
    32_000,
    1_200,
    120,
    50,
    true,
  ],
  [
    'PEN-BLU-10',
    'Blue Ballpoint Pens (box of 10)',
    'VEN-001',
    'Stationery',
    'box',
    9_000,
    1_800,
    15,
    20,
    true,
  ],
  ['FIL-ARCH-01', 'Lever Arch File', 'VEN-001', 'Stationery', 'piece', 12_000, 1_200, 40, 15, true],
  [
    'LAP-14-I5',
    '14-inch Business Laptop',
    'VEN-002',
    'Computers',
    'piece',
    6_250_000,
    1_800,
    4,
    5,
    true,
  ],
  [
    'MON-24-FHD',
    '24-inch Full HD Monitor',
    'VEN-002',
    'Computers',
    'piece',
    1_150_000,
    1_800,
    10,
    4,
    true,
  ],
  [
    'KBD-MSE-01',
    'Wireless Keyboard and Mouse Set',
    'VEN-002',
    'Accessories',
    'set',
    185_000,
    1_800,
    25,
    10,
    true,
  ],
  [
    'BOX-CORR-M',
    'Corrugated Box (Medium)',
    'VEN-003',
    'Packaging',
    'piece',
    4_500,
    1_200,
    400,
    200,
    true,
  ],
  [
    'TAP-BRN-48',
    'Brown Packing Tape 48 mm',
    'VEN-003',
    'Packaging',
    'roll',
    6_000,
    1_800,
    30,
    40,
    true,
  ],
  [
    'BUB-WRP-50',
    'Bubble Wrap Roll (50 m)',
    'VEN-003',
    'Packaging',
    'roll',
    85_000,
    1_800,
    12,
    5,
    true,
  ],
  [
    'DRL-18V-01',
    '18 V Cordless Drill',
    'VEN-004',
    'Power Tools',
    'piece',
    540_000,
    1_800,
    6,
    3,
    true,
  ],
  [
    'SPN-SET-12',
    'Combination Spanner Set (12 pieces)',
    'VEN-004',
    'Hand Tools',
    'set',
    220_000,
    1_800,
    9,
    4,
    true,
  ],
  [
    'LDR-ALU-6',
    'Aluminium Step Ladder (6 ft)',
    'VEN-004',
    'Hand Tools',
    'piece',
    480_000,
    1_800,
    2,
    2,
    true,
  ],
  [
    'GLV-NIT-100',
    'Nitrile Gloves (box of 100)',
    'VEN-005',
    'Personal Protection',
    'box',
    55_000,
    1_200,
    0,
    10,
    true,
  ],
  [
    'HLM-IND-01',
    'Industrial Safety Helmet',
    'VEN-005',
    'Personal Protection',
    'piece',
    35_000,
    1_800,
    50,
    20,
    true,
  ],
  [
    'VST-HV-L',
    'High-visibility Vest (L)',
    'VEN-005',
    'Personal Protection',
    'piece',
    18_000,
    500,
    80,
    30,
    true,
  ],
  [
    'CLN-FLR-5L',
    'Floor Cleaner (5 L)',
    'VEN-006',
    'Cleaning Chemicals',
    'can',
    65_000,
    1_800,
    18,
    10,
    true,
  ],
  [
    'TSU-ROL-12',
    'Tissue Rolls (pack of 12)',
    'VEN-006',
    'Consumables',
    'pack',
    42_000,
    1_200,
    6,
    15,
    true,
  ],
  [
    'MOP-STD-01',
    'Cotton Mop with Handle',
    'VEN-006',
    'Cleaning Equipment',
    'piece',
    30_000,
    1_800,
    10,
    5,
    false,
  ],
  [
    'CHR-ERG-01',
    'Ergonomic Office Chair',
    'VEN-007',
    'Seating',
    'piece',
    1_250_000,
    1_800,
    7,
    4,
    true,
  ],
  [
    'DSK-STD-120',
    'Office Desk (120 cm)',
    'VEN-007',
    'Desks',
    'piece',
    1_650_000,
    1_800,
    3,
    2,
    true,
  ],
  [
    'CAB-STL-4D',
    'Steel Filing Cabinet (4 drawer)',
    'VEN-007',
    'Storage',
    'piece',
    1_480_000,
    1_800,
    1,
    2,
    true,
  ],
  ['TEA-ASM-1K', 'Assam Tea (1 kg)', 'VEN-008', 'Beverages', 'pack', 48_000, 500, 20, 10, true],
  ['SGR-WHT-1K', 'White Sugar (1 kg)', 'VEN-008', 'Groceries', 'pack', 5_000, 0, 35, 20, true],
  [
    'SDA-CAN-24',
    'Soda Cans (pack of 24)',
    'VEN-008',
    'Beverages',
    'case',
    72_000,
    2_800,
    10,
    5,
    true,
  ],
].map(
  ([
    sku,
    name,
    vendorCode,
    category,
    unit,
    unitPricePaise,
    taxRateBps,
    stockQuantity,
    reorderLevel,
    isActive,
  ]) => ({
    sku,
    name,
    vendorCode,
    category,
    unit,
    unitPricePaise,
    taxRateBps,
    stockQuantity,
    reorderLevel,
    isActive,
  }),
);

const refuse = (reason) => {
  throw new Error(`Seed refused: ${reason}`);
};

// Every check runs before the first write; on refusal the database is untouched.
export async function seed({ env: source = process.env, confirm = false } = {}) {
  if (source.NODE_ENV === 'production') refuse('NODE_ENV is production');
  if (!confirm) refuse('pass --confirm to write demo data');

  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((i) => i.path.join('.')))];
    refuse(`missing or invalid ${names.join(', ')} (see docs/seed.md)`);
  }
  const env = parsed.data;

  if (mongoose.connection.readyState !== 1) await mongoose.connect(env.MONGODB_URI);
  const dbName = mongoose.connection.db.databaseName;
  if (dbName !== env.SEED_DB_NAME) {
    refuse(`connected database "${dbName}" does not match SEED_DB_NAME "${env.SEED_DB_NAME}"`);
  }

  // Existing records are kept as they are. A seed identity held by a record the seed did not
  // create is a conflict: refuse instead of overwriting or attaching demo data to it.
  const existingUsers = await User.find({ email: { $in: users.map((u) => u[1]) } });
  const existingVendors = await Vendor.find({
    vendorCode: { $in: vendors.map((v) => v.vendorCode) },
  });
  const existingProducts = await Product.find({ sku: { $in: products.map((p) => p.sku) } });
  const adminId = existingUsers.find((u) => u.email === ADMIN_EMAIL && u.isDemoAccount)?._id;
  const vendorByCode = new Map(existingVendors.map((v) => [v.vendorCode, v]));

  const conflicts = [
    ...existingUsers
      .filter((u) => !u.isDemoAccount)
      .map((u) => `user ${u.email} is not a demo account`),
    ...existingVendors
      .filter((v) => !adminId || !v.createdBy.equals(adminId))
      .map((v) => `vendor ${v.vendorCode} was not created by the seed`),
    ...existingProducts
      .filter((p) => {
        const seedVendor = vendorByCode.get(products.find((s) => s.sku === p.sku).vendorCode);
        return !seedVendor || !p.vendorId.equals(seedVendor._id);
      })
      .map((p) => `product ${p.sku} belongs to another vendor`),
  ];
  if (conflicts.length) refuse(`conflicting records: ${conflicts.join('; ')}`);

  const created = { users: 0, vendors: 0, products: 0 };
  const has = (list, key, value) => list.some((d) => d[key] === value);

  for (const [name, email, role, passwordVar] of users) {
    if (has(existingUsers, 'email', email)) continue;
    const passwordHash = await hashPassword(env[passwordVar]);
    await User.create({ name, email, role, status: 'ACTIVE', isDemoAccount: true, passwordHash });
    created.users += 1;
  }

  const createdBy = (await User.findOne({ email: ADMIN_EMAIL }))._id;
  for (const vendor of vendors) {
    if (vendorByCode.has(vendor.vendorCode)) continue;
    vendorByCode.set(vendor.vendorCode, await Vendor.create({ ...vendor, createdBy }));
    created.vendors += 1;
  }

  for (const { vendorCode, ...product } of products) {
    if (has(existingProducts, 'sku', product.sku)) continue;
    await Product.create({ ...product, vendorId: vendorByCode.get(vendorCode)._id });
    created.products += 1;
  }

  const present = {
    users: await User.countDocuments({ email: { $in: users.map((u) => u[1]) } }),
    vendors: await Vendor.countDocuments({ vendorCode: { $in: vendors.map((v) => v.vendorCode) } }),
    products: await Product.countDocuments({ sku: { $in: products.map((p) => p.sku) } }),
  };
  return { created, present };
}

// Connection strings can carry credentials; never echo them.
export const redact = (message) => message.replace(/\/\/[^\s/@]+@/g, '//<credentials>@');

if (import.meta.main) {
  try {
    const { created, present } = await seed({ confirm: process.argv.includes('--confirm') });
    console.log(
      `Seed complete. Created users=${created.users} vendors=${created.vendors} products=${created.products}; ` +
        `present users=${present.users} vendors=${present.vendors} products=${present.products}`,
    );
  } catch (err) {
    console.error(redact(err.message));
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
