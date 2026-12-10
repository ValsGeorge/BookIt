import { Module } from '@nestjs/common';
import { BookingsModule } from './bookings/bookings.module.js';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { HealthController } from './health/health.controller.ts';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    BookingsModule,
    PrismaModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
