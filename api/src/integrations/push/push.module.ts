import { Global, Module } from '@nestjs/common';
import { WebPushAdapter } from './web-push.adapter';

@Global()
@Module({ providers: [WebPushAdapter], exports: [WebPushAdapter] })
export class PushIntegrationModule {}
