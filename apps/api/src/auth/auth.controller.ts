import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from '@spendwise/domain';
import { ZodPipe } from '../common/zod.pipe';
import { JwtAuthGuard } from '../common/guards';
import { CurrentUser, type AppRequest, type AuthUser } from '../common/request-context';
import { AuthService } from './auth.service';
import { ACCESS_COOKIE, clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from './cookies';
import { env } from '../env';

const refreshCookie = (req: AppRequest) => (req.cookies as Record<string, string> | undefined)?.[REFRESH_COOKIE];

/** Per-IP limits for the endpoints worth brute-forcing. Everything else uses the global limit. */
const limit = (perMinute: number) => ({ default: { limit: env().NODE_ENV === 'test' ? 1_000 : perMinute, ttl: 60_000 } });

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly jwt: JwtService,
  ) {}

  /**
   * Always 200, so public pages can ask "is someone signed in?" without a 401 in the browser console.
   * Reports only whether the access cookie is currently valid; it never returns user data.
   */
  @Get('session')
  @SkipThrottle()
  async session(@Req() req: AppRequest) {
    const token = (req.cookies as Record<string, string> | undefined)?.[ACCESS_COOKIE];
    if (!token) return { authenticated: false };
    return this.jwt.verifyAsync(token).then(
      () => ({ authenticated: true }),
      () => ({ authenticated: false }),
    );
  }

  @Post('register')
  @Throttle(limit(5))
  async register(@Body(new ZodPipe(registerSchema)) body: RegisterInput, @Res({ passthrough: true }) res: Response) {
    const { user, tokens } = await this.auth.register(body);
    setAuthCookies(res, tokens);
    return { user };
  }

  @Post('login')
  @HttpCode(200)
  @Throttle(limit(10))
  async login(@Body(new ZodPipe(loginSchema)) body: LoginInput, @Res({ passthrough: true }) res: Response) {
    const { user, tokens } = await this.auth.login(body);
    setAuthCookies(res, tokens);
    return { user };
  }

  @Post('demo')
  @Throttle(limit(5))
  async demo(@Res({ passthrough: true }) res: Response) {
    const { user, tokens } = await this.auth.demo();
    setAuthCookies(res, tokens);
    return { user };
  }

  @Post('refresh')
  @HttpCode(204)
  @Throttle(limit(30))
  async refresh(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    try {
      setAuthCookies(res, await this.auth.refresh(refreshCookie(req)));
    } catch (e) {
      clearAuthCookies(res);
      throw e;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(refreshCookie(req));
    clearAuthCookies(res);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }
}
