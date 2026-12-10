import { Global, Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { CacheService } from './cache.service';

/** In-memory cache (spec §6.4): per-process, fine for the single-instance deployment. */
@Global()
@Module({
    imports: [CacheModule.register({ ttl: 2 * 60 * 1000 })],
    providers: [CacheService],
    exports: [CacheService],
})
export class AppCacheModule {}
