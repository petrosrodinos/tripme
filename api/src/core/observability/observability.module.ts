import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '@/core/databases/prisma/prisma.module';
import { IntegrationCallService } from './integration-call.service';
import { UsageService } from './usage.service';

@Global()
@Module({
    imports: [PrismaModule],
    providers: [IntegrationCallService, UsageService],
    exports: [IntegrationCallService, UsageService],
})
export class ObservabilityModule {}
