import { Global, Module } from '@nestjs/common';
import { GoogleConfig } from './config/google.config';
import { GooglePlacesService } from './places/google-places.service';
import { GoogleRoutesService } from './routes/google-routes.service';
import { GoogleStaticMapsService } from './static-maps/google-static-maps.service';

@Global()
@Module({
    providers: [GoogleConfig, GooglePlacesService, GoogleRoutesService, GoogleStaticMapsService],
    exports: [GoogleConfig, GooglePlacesService, GoogleRoutesService, GoogleStaticMapsService],
})
export class GoogleIntegrationModule {}
