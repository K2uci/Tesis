import { PrismaClient } from '@prisma/client';

const global_ = globalThis;
export const prisma = global_.__prisma || new PrismaClient();
if (process.env.NODE_ENV !== 'production') global_.__prisma = prisma;
