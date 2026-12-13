import { Global, Module } from '@nestjs/common';
import { WebPushAdapter } from './web-push.adapter';
import { FcmAdapter } from './fcm.adapter';

@Global()
@Module({ providers: [WebPushAdapter, FcmAdapter], exports: [WebPushAdapter, FcmAdapter] })
export class PushIntegrationModule {}
