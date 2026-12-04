/**
 * Начальные данные: первый пользователь. Повторный запуск безопасен (upsert).
 * Справочники (СП по сборникам ГЭСН, производственный календарь) добавятся по этапам.
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { hashPassword } from '../src/common/auth/password.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) return;
  const passwordHash = await hashPassword(password);
  // SEED_ADMIN_RESET=true — аварийный сброс забытого пароля
  const reset = process.env.SEED_ADMIN_RESET === 'true';
  await prisma.user.upsert({
    where: { email },
    update: reset ? { passwordHash, isActive: true, failedLogins: 0, lockedUntil: null } : {},
    create: { email, passwordHash, fullName: 'Инженер ПТО', role: 'admin' },
  });
}

await seedAdmin();
await prisma.$disconnect();
console.warn(
  process.env.SEED_ADMIN_RESET === 'true'
    ? 'Seed: пароль пользователя сброшен'
    : 'Seed: пользователь готов',
);
