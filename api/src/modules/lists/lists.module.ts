import { Module } from '@nestjs/common';
import { PlacesModule } from '@/modules/places/places.module';
import { ListsController } from './lists.controller';
import { ListsService } from './lists.service';

@Module({
    imports: [PlacesModule],
    controllers: [ListsController],
    providers: [ListsService],
    exports: [ListsService],
})
export class ListsModule {}
