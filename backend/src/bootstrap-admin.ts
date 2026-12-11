import { AccountStatus, Prisma, Role } from '@prisma/client';
import { z } from 'zod';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { generateOpaqueToken, hashToken } from './utils/crypto';

const adminInput = z.object({
  email: z.string().trim().email().toLowerCase(),
  fullName: z.string().trim().min(2).max(100),
});

async function bootstrap() {
  const input = adminInput.parse({
    email: process.env.BOOTSTRAP_ADMIN_EMAIL,
    fullName: process.env.BOOTSTRAP_ADMIN_NAME,
  });
  const token = generateOpaqueToken();

  await prisma.$transaction(async (tx) => {
    const existing = await tx.user.findFirst({ where: { role: Role.ADMIN } });
    if (existing) {
      throw new Error('An administrator already exists. Use the existing account or the institution’s account recovery process.');
    }
    await tx.user.create({
      data: {
        ...input,
        role: Role.ADMIN,
        status: AccountStatus.PENDING,
        inviteTokenHash: hashToken(token),
        inviteExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  const activation = new URL('/activate-account', env.FRONTEND_URL);
  activation.searchParams.set('token', token);
  console.log('Private, single-use administrator activation link (expires in one hour):');
  console.log(activation.toString());
}

bootstrap()
  .catch((error: unknown) => {
    console.error(error instanceof z.ZodError
      ? 'Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_NAME to a valid campus email and name.'
      : error instanceof Prisma.PrismaClientKnownRequestError
        ? 'Administrator creation failed. Check the migration, email availability, and whether another bootstrap ran.'
        : error instanceof Error ? error.message : 'Administrator creation failed.');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
