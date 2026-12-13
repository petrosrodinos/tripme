import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { parseCorsUrls, resolveCorsOrigins } from './shared/config/cors';
import { BrandingService } from './modules/agencies/services/branding.service';

/** The native iOS / Android apps (Capacitor WebView, spec §12.3) call the API from these origins. */
const NATIVE_APP_ORIGINS = ['capacitor://localhost', 'https://localhost'];

async function bootstrap() {
    const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
    // Behind a reverse proxy in production: needed for correct client IPs (rate limits, audit).
    app.set('trust proxy', 1);
    app.disable('x-powered-by');
    app.useBodyParser('json', { limit: '1mb' });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidUnknownValues: false }));
    app.enableShutdownHooks();

    if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
        const swaggerConfig = new DocumentBuilder().setTitle('TripMe API').setDescription('TripMe API documentation').setVersion('1.0').addBearerAuth().build();
        SwaggerModule.setup('api', app, SwaggerModule.createDocument(app, swaggerConfig));
    }

    const corsOrigins = resolveCorsOrigins({
        nodeEnv: process.env.NODE_ENV,
        corsUrls: parseCorsUrls(process.env.CORS_URLS),
        appUrl: process.env.APP_URL,
        landingUrl: process.env.LANDING_URL,
    });
    // Besides the configured origins, any agency's registered custom domain (white-label, spec §12.9).
    const branding = app.get(BrandingService);
    app.enableCors({
        origin: (origin: string | undefined, done: (err: Error | null, allow?: boolean) => void) => {
            if (!origin || corsOrigins.includes(origin) || NATIVE_APP_ORIGINS.includes(origin)) return done(null, true);
            branding.isCustomDomainOrigin(origin).then(
                (ok) => done(null, ok),
                () => done(null, false),
            );
        },
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
        exposedHeaders: ['Content-Disposition', 'Retry-After'],
    });

    const port = process.env.PORT ? Number(process.env.PORT) : 3000;
    await app.listen(port);
    new Logger('Bootstrap').log(`TripMe API listening on ${port}`);
}
bootstrap();
