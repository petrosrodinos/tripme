import { Global, Module } from '@nestjs/common';
import { GeocodingAdapter } from './geocoding.adapter';

@Global()
@Module({ providers: [GeocodingAdapter], exports: [GeocodingAdapter] })
export class GeocodingIntegrationModule {}
