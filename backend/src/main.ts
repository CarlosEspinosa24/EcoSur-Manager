import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { API_PREFIX, setupApp } from './setup-app.js';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  setupApp(app);

  const config = app.get(ConfigService);
  const port = config.getOrThrow<number>('PORT');
  // 0.0.0.0 permite conectarse desde el teléfono en la misma red Wi-Fi durante el desarrollo.
  await app.listen(port, '0.0.0.0');

  const logger = new Logger('Bootstrap');
  logger.log(`API escuchando en http://localhost:${port}/${API_PREFIX}`);
  if (config.get<boolean>('SWAGGER_ENABLED'))
    logger.log(`Swagger: http://localhost:${port}/api/docs`);
}
await bootstrap();
