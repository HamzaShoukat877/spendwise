import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule, PrismaService } from './prisma/prisma.service';
import { AuditController, AuditService } from './audit/audit.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { DemoService } from './demo/demo.service';
import { LoginLimiter } from './auth/login-limiter';
import { OrgsController } from './orgs/orgs.controller';
import { OrgsService } from './orgs/orgs.service';
import { CategoriesController, CategoriesService } from './categories/categories.controller';
import { ExpensesController } from './expenses/expenses.controller';
import { ExpensesService } from './expenses/expenses.service';
import { ReportsController, ReportsService } from './reports/reports.controller';
import { JwtAuthGuard, OrgGuard } from './common/guards';
import { env } from './env';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  }
}

@Module({
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      global: true,
      // Pin the algorithm and issuer so a token signed any other way is rejected.
      useFactory: () => ({
        secret: env().JWT_ACCESS_SECRET,
        signOptions: { algorithm: 'HS256', issuer: 'spendwise' },
        verifyOptions: { algorithms: ['HS256'], issuer: 'spendwise' },
      }),
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: env().NODE_ENV === 'test' ? 10_000 : 300 }]),
  ],
  controllers: [HealthController, AuthController, OrgsController, CategoriesController, ExpensesController, ReportsController, AuditController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    LoginLimiter,
    DemoService,
    AuditService,
    AuthService,
    OrgsService,
    CategoriesService,
    ExpensesService,
    ReportsService,
    JwtAuthGuard,
    OrgGuard,
  ],
})
export class AppModule {}
