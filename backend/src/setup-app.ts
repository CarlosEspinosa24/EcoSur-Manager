import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';

export const API_PREFIX = 'api/v1';

/**
 * Configuración compartida por `main.ts` y las pruebas de integración,
 * para que las pruebas ejerciten exactamente la misma API que producción.
 */
export function setupApp(app: INestApplication) {
  const config = app.get(ConfigService);

  app.use(helmet());
  (app as NestExpressApplication).set('trust proxy', 1); // detrás de un proxy HTTPS en producción
  (app as NestExpressApplication).useBodyParser('json', { limit: '1mb' });

  const origins = (config.get<string>('CORS_ORIGINS') ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  // En desarrollo también se acepta la versión web de Expo (puerto 8081) desde cualquier host
  // de la red local, para poder probar la app en el navegador. En producción, solo CORS_ORIGINS.
  const isProduction = config.get<string>('NODE_ENV') === 'production';
  const expoWebDev = /^http:\/\/[^/]+:8081$/;
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin) return callback(null, true); // apps nativas y herramientas como curl no envían Origin
      callback(null, origins.includes(origin) || (!isProduction && expoWebDev.test(origin)));
    },
    credentials: false,
  });

  app.setGlobalPrefix(API_PREFIX);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // elimina propiedades no declaradas en el DTO
      forbidNonWhitelisted: true, // ...y rechaza la solicitud si las hay
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.enableShutdownHooks();

  if (config.get<boolean>('SWAGGER_ENABLED')) {
    const doc = new DocumentBuilder()
      .setTitle('EcoSur Manager API')
      .setDescription(
        'API REST de EcoSur Manager. Los importes se envían y reciben como texto decimal ("1500.00") para no perder precisión.',
      )
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, doc), {
      swaggerOptions: { persistAuthorization: true },
    });
  }
}
