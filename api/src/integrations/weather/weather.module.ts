import { Global, Module } from '@nestjs/common';
import { WeatherAdapter } from './weather.adapter';

@Global()
@Module({ providers: [WeatherAdapter], exports: [WeatherAdapter] })
export class WeatherIntegrationModule {}
