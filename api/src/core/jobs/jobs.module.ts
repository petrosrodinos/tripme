import { Global, Module } from '@nestjs/common';
import { JobWorkerService } from './job-worker.service';
import { JobsService } from './jobs.service';

@Global()
@Module({
    providers: [JobsService, JobWorkerService],
    exports: [JobsService],
})
export class JobsModule {}
