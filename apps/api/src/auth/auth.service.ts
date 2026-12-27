import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import type { LoginInput, RegisterInput } from '@spendwise/domain';
import { PrismaService } from '../prisma/prisma.service';
import { newToken, sha256 } from '../common/crypto';
import { env } from '../env';
import { DemoService } from '../demo/demo.service';
import { LoginLimiter } from './login-limiter';

export interface IssuedTokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  /** Verified against for unknown emails, so they take as long as a wrong password. */
  private readonly dummyHash = argon2.hash(randomUUID());

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly limiter: LoginLimiter,
    private readonly demos: DemoService,
  ) {}

  async register(input: RegisterInput) {
    const exists = await this.prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
    if (exists) throw new ConflictException({ error: 'EMAIL_TAKEN', message: 'An account with this email already exists' });
    const user = await this.prisma.user.create({
      data: { email: input.email, name: input.name, passwordHash: await argon2.hash(input.password) },
      select: { id: true, email: true, name: true },
    });
    return { user, tokens: await this.issue(user.id, user.email) };
  }

  async login(input: LoginInput) {
    this.limiter.assertAllowed(input.email);
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const valid = await argon2.verify(user?.passwordHash ?? (await this.dummyHash), input.password).catch(() => false);
    if (!user || !valid) {
      this.limiter.recordFailure(input.email);
      throw new UnauthorizedException({ error: 'BAD_CREDENTIALS', message: 'Email or password is incorrect' });
    }
    this.limiter.recordSuccess(input.email);
    return { user: { id: user.id, email: user.email, name: user.name }, tokens: await this.issue(user.id, user.email) };
  }

  /** Signs the visitor in as the owner of a new sample workspace. */
  async demo() {
    const user = await this.demos.create();
    return { user, tokens: await this.issue(user.id, user.email) };
  }

  /**
   * Rotates the refresh token. If a token that was already rotated is presented again,
   * someone copied it: revoke every token in that family and force a fresh sign-in.
   */
  async refresh(presented: string | undefined): Promise<IssuedTokens> {
    if (!presented) throw this.expired();
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(presented) },
      include: { user: { select: { email: true } } },
    });
    if (!row) throw this.expired();
    if (row.revokedAt) {
      await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      throw this.expired();
    }
    if (row.expiresAt < new Date()) throw this.expired();

    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: row.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count === 0) throw this.expired(); // lost a race with a parallel refresh
    return this.issue(row.userId, row.user.email, row.familyId);
  }

  async logout(presented: string | undefined) {
    if (!presented) return;
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(presented) } });
    if (row) await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId }, data: { revokedAt: new Date() } });
  }

  me(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        memberships: { select: { role: true, org: { select: { id: true, name: true, slug: true } } }, orderBy: { createdAt: 'asc' } },
      },
    });
  }

  private async issue(userId: string, email: string, familyId: string = randomUUID()): Promise<IssuedTokens> {
    const refreshToken = newToken();
    // Housekeeping: a user's expired refresh tokens are no longer needed, even for reuse detection.
    await this.prisma.refreshToken.deleteMany({ where: { userId, expiresAt: { lt: new Date() } } });
    await this.prisma.refreshToken.create({
      data: {
        userId,
        familyId,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + env().REFRESH_TOKEN_TTL_DAYS * 86_400_000),
      },
    });
    const accessToken = await this.jwt.signAsync({ sub: userId, email }, { expiresIn: env().ACCESS_TOKEN_TTL_SECONDS });
    return { accessToken, refreshToken };
  }

  private expired() {
    return new UnauthorizedException({ error: 'SESSION_EXPIRED', message: 'Please sign in again' });
  }
}
