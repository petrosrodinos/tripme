import { Module } from '@nestjs/common';
import { PlacesController } from './places.controller';
import { NearbyService } from './services/nearby.service';
import { PlaceStoreService } from './services/place-store.service';
import { PlaceSourcesService } from './services/place-sources.service';
import { SummariesService } from './services/summaries.service';
import { PlaceDetailsService } from './services/place-details.service';
import { PlaceSearchService } from './services/place-search.service';
import { IdentifyService } from './services/identify.service';
import { PhotoUrlService } from './services/photo-url.service';
import { PlacePhotosService } from './services/place-photos.service';

@Module({
    controllers: [PlacesController],
    providers: [NearbyService, PlaceStoreService, PlaceSourcesService, SummariesService, PlaceDetailsService, PlaceSearchService, IdentifyService, PhotoUrlService, PlacePhotosService],
    exports: [NearbyService, PlaceStoreService, PlaceSourcesService, SummariesService, PlaceDetailsService, PhotoUrlService],
})
export class PlacesModule {}
