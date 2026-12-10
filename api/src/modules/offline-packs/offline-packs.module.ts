import { Module } from '@nestjs/common';
import { PlacesModule } from '@/modules/places/places.module';
import { ListsModule } from '@/modules/lists/lists.module';
import { OfflinePacksController } from './offline-packs.controller';
import { OfflinePacksService } from './offline-packs.service';

@Module({
    imports: [PlacesModule, ListsModule],
    controllers: [OfflinePacksController],
    providers: [OfflinePacksService],
})
export class OfflinePacksModule {}
