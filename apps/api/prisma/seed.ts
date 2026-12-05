import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const day = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * day);

async function main() {
  await prisma.user.deleteMany({ where: { email: { in: ['demo@grocery.app', 'riya@grocery.app'] } } });
  const password = await bcrypt.hash('demo1234', 10);
  const demo = await prisma.user.create({ data: { email: 'demo@grocery.app', name: 'Aarav Sharma', password } });
  const riya = await prisma.user.create({ data: { email: 'riya@grocery.app', name: 'Riya Sharma', password } });

  const hh = await prisma.household.create({
    data: { name: 'Sharma Family', members: { create: [{ userId: demo.id, role: 'OWNER' }, { userId: riya.id }] }, lists: { create: { title: 'Main List' } } },
    include: { lists: true },
  });

  const mk = (name: string, defaultUnit: any, category: string, aisle: string, minQty: number, extra: any = {}) =>
    prisma.item.create({ data: { householdId: hh.id, name, defaultUnit, category, preferredAisle: aisle, minQty, ...extra } });
  const milk = await mk('Amul Milk', 'L', 'Dairy', 'Aisle 1 · Dairy', 1, { barcode: '8901262010016', preferredStore: 'BigBasket', avgDailyUse: 0.8 });
  const tomato = await mk('Tomato', 'KG', 'Produce', 'Aisle 4 · Produce', 0.5, { avgDailyUse: 0.2 });
  const onion = await mk('Onion', 'KG', 'Produce', 'Aisle 4 · Produce', 1);
  const rice = await mk('Basmati Rice', 'KG', 'Staples', 'Aisle 2 · Staples', 1);
  const atta = await mk('Aashirvaad Atta', 'KG', 'Staples', 'Aisle 2 · Staples', 2, { barcode: '8904004400410' });
  const paneer = await mk('Paneer', 'G', 'Dairy', 'Aisle 1 · Dairy', 200);
  const parle = await mk('Parle-G', 'PACK', 'Snacks', 'Aisle 6 · Snacks', 1, { barcode: '8901719101215' });
  const oil = await mk('Sunflower Oil', 'L', 'Staples', 'Aisle 2 · Staples', 1);

  const lot = (itemId: string, qty: number, unit: any, exp: number | null, consumed = 0, bought = 0) =>
    prisma.inventoryLot.create({ data: { itemId, qty, unit, consumedQty: consumed, expiryAt: exp === null ? null : inDays(exp), boughtAt: inDays(-bought) } });
  await lot(milk.id, 2, 'L', 1, 1.2, 2);       // nearly out + expiring tomorrow
  await lot(tomato.id, 1, 'KG', 2, 0.6, 3);    // low stock + expiring soon
  await lot(onion.id, 3, 'KG', 20);
  await lot(rice.id, 5, 'KG', 300, 1.5, 12);
  await lot(atta.id, 5, 'KG', 90, 4.2, 20);    // low stock
  await lot(paneer.id, 400, 'G', -1, 0, 6);    // already expired
  await lot(parle.id, 3, 'PACK', 60, 1, 9);
  await lot(oil.id, 1, 'L', 180, 0.2, 15);

  // 30 days of consumption so the usage-rate engine has something to learn from
  for (let i = 1; i <= 14; i++) {
    await prisma.usageEvent.create({ data: { itemId: milk.id, qty: 0.8, type: 'CONSUME', createdAt: inDays(-i * 2) } });
    await prisma.usageEvent.create({ data: { itemId: tomato.id, qty: 0.2, type: 'CONSUME', createdAt: inDays(-i * 2) } });
  }
  await prisma.usageEvent.create({ data: { itemId: paneer.id, qty: 250, type: 'WASTE', createdAt: inDays(-9) } });

  const prices: [string, string, number[]][] = [
    [milk.id, 'BigBasket', [60, 62, 62, 64]], [milk.id, 'DMart', [58, 59, 60, 61]], [tomato.id, 'Local Mandi', [28, 30, 25, 32]],
    [atta.id, 'DMart', [255, 252, 248, 245]], [rice.id, 'BigBasket', [118, 120, 124, 130]], [parle.id, 'Kirana', [10, 10, 10, 10]],
  ];
  for (const [itemId, store, series] of prices)
    for (let i = 0; i < series.length; i++) await prisma.priceHistory.create({ data: { itemId, store, price: series[i], recordedAt: inDays(-(series.length - i) * 15) } });

  await prisma.recipe.create({ data: { householdId: hh.id, title: 'Paneer Butter Masala', stepsMd: '1. Sauté onions and tomatoes.\n2. Blend to a smooth gravy.\n3. Simmer with cream and spices.\n4. Add paneer cubes and cook 5 min.',
    ingredients: { create: [{ itemId: paneer.id, name: 'Paneer', qty: 250, unit: 'G' }, { itemId: tomato.id, name: 'Tomato', qty: 0.5, unit: 'KG' },
      { itemId: onion.id, name: 'Onion', qty: 0.3, unit: 'KG' }, { name: 'Fresh Cream', qty: 100, unit: 'ML' }, { name: 'Kasuri Methi', qty: 1, unit: 'TBSP' }] } } });
  await prisma.recipe.create({ data: { householdId: hh.id, title: 'Jeera Rice', stepsMd: '1. Rinse rice.\n2. Temper cumin in oil.\n3. Add rice and water, cook 15 min.',
    ingredients: { create: [{ itemId: rice.id, name: 'Basmati Rice', qty: 0.4, unit: 'KG' }, { itemId: oil.id, name: 'Sunflower Oil', qty: 2, unit: 'TBSP' }, { name: 'Cumin Seeds', qty: 1, unit: 'TSP' }] } } });

  await prisma.groceryEntry.createMany({ data: [
    { listId: hh.lists[0].id, itemId: milk.id, qty: 2, unit: 'L', source: 'lowstock' },
    { listId: hh.lists[0].id, customText: 'Coriander bunch', qty: 1, unit: 'PIECE', source: 'manual' },
  ] });
  await prisma.notification.create({ data: { householdId: hh.id, type: 'expiry', title: '2 item(s) expire within 3 days', body: 'Amul Milk, Tomato. Plan meals around them.' } });

  console.log('Seeded. Login: demo@grocery.app / demo1234 (member: riya@grocery.app)');
}
main().finally(() => prisma.$disconnect());
