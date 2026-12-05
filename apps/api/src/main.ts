import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';

export async function createApp() {
  const app = await NestFactory.create(AppModule);
  app.use(helmet());
  const origins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  app.enableCors({ origin: origins.length ? origins : true, credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: false }));
  app.enableShutdownHooks();
  return app;
}

async function bootstrap() {
  if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'change-me'))
    new Logger('Security').warn('JWT_SECRET is unset or the default. Set a long random value before going live.');
  const app = await createApp();
  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Smart Grocery API').setVersion('1.0').addBearerAuth().build());
  SwaggerModule.setup('docs', app, doc);
  await app.listen(+(process.env.PORT || 3001), '0.0.0.0');
}
if (require.main === module) bootstrap();
