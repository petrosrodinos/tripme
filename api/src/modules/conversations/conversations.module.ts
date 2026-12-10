import { Module } from '@nestjs/common';
import { PlacesModule } from '@/modules/places/places.module';
import { ConversationsController } from './conversations.controller';
import { ConversationsService } from './services/conversations.service';
import { QaService } from './services/qa.service';

@Module({
    imports: [PlacesModule],
    controllers: [ConversationsController],
    providers: [ConversationsService, QaService],
})
export class ConversationsModule {}
