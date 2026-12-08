import 'reflect-metadata';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Body, Controller, Get, Header, Headers, HttpCode, Inject, Module, NotFoundException, Post, UnauthorizedException } from '@nestjs/common';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { SantaService } from './santa.service.js';
import { serveSwagger } from './swagger.js';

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

@Controller('admin')
class SantaAdminController {
  constructor(@Inject(SantaService) private readonly santa: SantaService) {}

  @Post('entries/search')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  search(@Body() body: unknown, @Headers('authorization') authorization: string | undefined) {
    this.requireAdmin(authorization);
    return this.santa.findEntries(body);
  }

  @Post('entries/rotate-code')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  rotate(@Body() body: unknown, @Headers('authorization') authorization: string | undefined) {
    this.requireAdmin(authorization);
    return this.santa.rotateCode(body);
  }

  private requireAdmin(authorization: string | undefined) {
    const configured = process.env.SANTA_ADMIN_TOKEN;
    if (!configured || !/^[a-fA-F0-9]{64}$/.test(configured)) throw new NotFoundException();
    const supplied = authorization?.match(/^Bearer ([a-fA-F0-9]{64})$/i)?.[1];
    const digest = (value: string) => createHash('sha256').update(value).digest();
    if (!supplied || !timingSafeEqual(digest(configured), digest(supplied))) {
      throw new UnauthorizedException();
    }
  }
}

@Module({
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
  controllers: [SantaController, SantaAdminController],
  providers: [SantaService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
class AppModule {}

process.umask(0o077);
const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['log', 'error', 'warn'] });
app.setGlobalPrefix('api');
serveSwagger(app);
if (process.env.STATIC_WEB_DIR) app.useStaticAssets(process.env.STATIC_WEB_DIR);
app.enableShutdownHooks();
if (process.env.BEHIND_PROXY === '1') app.getHttpAdapter().getInstance().set('trust proxy', 1);
await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? '127.0.0.1');
