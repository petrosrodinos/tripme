import { Module } from '@nestjs/common';
import { PrismaModule } from '@/core/databases/prisma/prisma.module';
import { PostgresHealthChecker } from './checkers/postgres.health';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

@Module({
    imports: [PrismaModule],
    controllers: [HealthController],
    providers: [HealthService, PostgresHealthChecker],
})
export class HealthModule {}
