import { Module } from '@nestjs/common';
import { PlacesModule } from '@/modules/places/places.module';
import { ListsModule } from '@/modules/lists/lists.module';
import { JournalController } from './journal.controller';
import { JournalService } from './journal.service';

@Module({
    imports: [PlacesModule, ListsModule],
    controllers: [JournalController],
    providers: [JournalService],
    exports: [JournalService],
})
export class JournalModule {}
