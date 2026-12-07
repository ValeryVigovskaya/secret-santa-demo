import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Body, Controller, Get, Header, Headers, HttpCode, Inject, Module, Post } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { SantaService } from './santa.service.js';

@Controller()
class SantaController {
  constructor(@Inject(SantaService) private readonly santa: SantaService) {}

  @Get('status')
  @Header('Cache-Control', 'no-store')
  status() {
    return this.santa.status();
  }

  @Post('register')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  register(@Body() body: unknown, @Headers('idempotency-key') key: unknown) {
    return this.santa.register(body, key);
  }

  @Post('entry/read')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  read(@Body() body: unknown) {
    return this.santa.getEntry(body);
  }

  @Post('entry/update')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  update(@Body() body: unknown) {
    return this.santa.updateEntry(body);
  }

  @Post('result/check')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  checkResult(@Body() body: unknown) {
    return this.santa.result(body, false);
  }

  @Post('result')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  result(@Body() body: unknown) {
    return this.santa.result(body, true).recipient;
  }
}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  controllers: [SantaController],
  providers: [SantaService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class AppModule {}

process.umask(0o077);
const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['log', 'error', 'warn'] });
app.setGlobalPrefix('api');
if (process.env.STATIC_WEB_DIR) app.useStaticAssets(process.env.STATIC_WEB_DIR);
app.enableShutdownHooks();
if (process.env.BEHIND_PROXY === '1') app.getHttpAdapter().getInstance().set('trust proxy', 1);
await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1');
