import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

export const API_PREFIX = 'api/v1';

/**
 * Sirve la web compilada (Expo, aplicación de una sola página) desde la misma dirección que la API.
 * Las rutas sin extensión fuera de /api (p. ej. /quotes/123) devuelven index.html para que
 * Expo Router resuelva la pantalla; /api/* nunca devuelve la web.
 */
function serveWeb(app: NestExpressApplication, webDir: string) {
  const root = resolve(webDir);
  const indexHtml = join(root, 'index.html');
  if (!existsSync(indexHtml)) {
    throw new Error(`WEB_DIR=${webDir} no contiene index.html. Compila la web con: npm run build:web`);
  }
  app.useStaticAssets(root, { index: false });
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isPage =
      (req.method === 'GET' || req.method === 'HEAD') &&
      !req.path.startsWith('/api/') &&
      req.path !== '/api' &&
      extname(req.path) === '';
    if (!isPage) return next();
    res.setHeader('Cache-Control', 'no-cache'); // tras compilar de nuevo, el navegador toma la versión nueva
    res.sendFile(indexHtml);
  });
}

/**
 * Configuración compartida por `main.ts` y las pruebas de integración,
 * para que las pruebas ejerciten exactamente la misma API que producción.
 */
export function setupApp(app: INestApplication) {
  const config = app.get(ConfigService);

  app.use(
    helmet({
      contentSecurityPolicy: {
        // Se conservan las directivas por defecto de helmet, con dos ajustes para la web compilada:
        directives: {
          // Imágenes protegidas: expo-image las descarga con el token y las muestra como blob:.
          'img-src': ["'self'", 'data:', 'blob:'],
          // En la red local la app se abre por http://IP:3000; forzar https impediría cargarla.
          'upgrade-insecure-requests': null,
        },
      },
    }),
  );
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
  const webDir = config.get<string>('WEB_DIR');
  if (webDir) serveWeb(app as NestExpressApplication, webDir);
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
