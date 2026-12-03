// Creates the first OWNER admin, and optionally demo data for local development.
//   pnpm db:seed -- --email you@example.com --name "Sukhmani Kaur" --password '…'
//   pnpm db:seed -- --demo            (adds sample customers, orders, karigars, costs)
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import { parseArgs } from 'node:util';
import { hashPassword } from '../auth/password.js';
import { adminUsers, costs, customers, orderItems, orders, payments, wagePayments, workers, workLogs } from './schema.js';

try { process.loadEnvFile('.env'); } catch { /* env provided by the environment */ }

const { values: args } = parseArgs({
  options: { email: { type: 'string' }, name: { type: 'string' }, password: { type: 'string' }, demo: { type: 'boolean', default: false } },
});
const db = drizzle({ connection: process.env.DATABASE_URL! });

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

if (args.email) {
  if (!args.password || args.password.length < 10) throw new Error('--password must be at least 10 characters');
  const [existing] = await db.select().from(adminUsers).where(eq(adminUsers.email, args.email.toLowerCase()));
  if (existing) {
    console.log(`Admin ${args.email} already exists — nothing changed.`);
  } else {
    await db.insert(adminUsers).values({ email: args.email.toLowerCase(), name: args.name ?? 'Owner', role: 'OWNER', passwordHash: await hashPassword(args.password) });
    console.log(`Created owner ${args.email}`);
  }
}

if (args.demo) {
  const [c1, c2, c3] = await db
    .insert(customers)
    .values([
      { name: 'Demo — Ananya Sharma', phone: '+91 98100 00001', email: 'ananya@example.com', city: 'Delhi', country: 'India' },
      { name: 'Demo — Priya Kaur', phone: '+44 7700 900001', email: 'priya@example.com', city: 'London', country: 'United Kingdom' },
      { name: 'Demo — Meher Gill', phone: '+91 98720 00003', city: 'Ludhiana', country: 'India' },
    ])
    .returning();
  const mk = async (customerId: string, title: string, status: typeof orders.$inferInsert.status, delivery: number, items: { name: string; unitPriceMinor: number; size?: 'M' | 'CUSTOM' }[], currency: 'INR' | 'GBP' = 'INR') => {
    const [o] = await db.insert(orders).values({ customerId, title, status, currency, orderDate: day(-20), deliveryDate: day(delivery), isCustomSize: items.some((i) => i.size === 'CUSTOM') }).returning();
    await db.insert(orderItems).values(items.map((it, i) => ({ orderId: o.id, position: i, name: it.name, size: it.size ?? 'M', quantity: 1, unitPriceMinor: it.unitPriceMinor })));
    return o;
  };
  const o1 = await mk(c1.id, 'Gulnoor bridal set', 'IN_PRODUCTION', 12, [{ name: 'Gulnoor', unitPriceMinor: 17_500_000, size: 'CUSTOM' }]);
  const o2 = await mk(c2.id, 'Neelam sharara for sangeet', 'CONFIRMED', 25, [{ name: 'Neelam', unitPriceMinor: 32_000 }], 'GBP');
  const o3 = await mk(c3.id, 'Heera co-ord set', 'READY', 2, [{ name: 'Heera Kurta', unitPriceMinor: 480_000 }, { name: 'Heera Pants', unitPriceMinor: 280_000 }]);
  await db.insert(payments).values([
    { orderId: o1.id, method: 'BANK_TRANSFER', status: 'CAPTURED', amountMinor: 7_500_000, currency: 'INR', paidAt: new Date(), reference: 'Advance' },
    { orderId: o3.id, method: 'UPI', status: 'CAPTURED', amountMinor: 760_000, currency: 'INR', paidAt: new Date() },
  ]);
  await db.insert(costs).values([
    { orderId: o1.id, category: 'FABRIC', description: 'Velvet + organza', amountMinor: 2_200_000, spentOn: day(-18) },
    { orderId: o1.id, category: 'EMBROIDERY', description: 'Zari, dabka, sequins', amountMinor: 1_400_000, spentOn: day(-15) },
    { orderId: o3.id, category: 'FABRIC', description: 'Cotton', amountMinor: 120_000, spentOn: day(-10) },
    { orderId: null, category: 'OVERHEAD', description: 'Studio rent', amountMinor: 2_500_000, spentOn: day(-5) },
  ]);
  const [w1, w2] = await db
    .insert(workers)
    .values([
      { name: 'Demo — Rafiq (embroidery)', skill: 'EMBROIDERY', wageType: 'PER_PIECE', rateMinor: 150_000 },
      { name: 'Demo — Sunita (tailor)', skill: 'TAILORING', wageType: 'DAILY', rateMinor: 80_000 },
    ])
    .returning();
  await db.insert(workLogs).values([
    { workerId: w1.id, orderId: o1.id, workedOn: day(-8), description: 'Lehenga panels embroidery', quantity: 4, rateMinor: 150_000, amountMinor: 600_000 },
    { workerId: w2.id, orderId: o3.id, workedOn: day(-6), description: 'Stitching', quantity: 3, rateMinor: 80_000, amountMinor: 240_000 },
  ]);
  await db.insert(wagePayments).values({ workerId: w1.id, amountMinor: 300_000, paidOn: day(-3), method: 'UPI' });
  console.log(`Demo data added: 3 customers, orders ${[o1, o2, o3].map((o) => o.number).join(', ')}, 2 karigars.`);
}

process.exit(0);
