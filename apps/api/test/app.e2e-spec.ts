import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/setup';
import { PrismaService } from '../src/prisma/prisma.service';

/**
 * Runs against a real Postgres (DATABASE_URL). Each suite starts from empty tables.
 * Covers the rules that matter most: tenant isolation, role checks, the approval workflow,
 * refresh-token rotation and concurrent approvals.
 */
describe('spendwise API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const pw = 'correct-horse-42';

  const agent = () => request.agent(app.getHttpServer());
  async function signUp(name: string, email: string) {
    const a = agent();
    await a.post('/api/auth/register').send({ name, email, password: pw }).expect(201);
    return a;
  }

  let owner: ReturnType<typeof agent>;
  let manager: ReturnType<typeof agent>;
  let member: ReturnType<typeof agent>;
  let outsider: ReturnType<typeof agent>;
  let travelId: string;
  let mealsId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
    prisma = app.get(PrismaService);
    await prisma.$executeRawUnsafe(
      'TRUNCATE "AuditLog","Expense","Category","Invitation","Membership","RefreshToken","Organization","User" CASCADE',
    );

    owner = await signUp('Olivia Owner', 'owner@e2e.test');
    manager = await signUp('Marco Manager', 'manager@e2e.test');
    member = await signUp('Mina Member', 'member@e2e.test');
    outsider = await signUp('Oscar Outsider', 'outsider@e2e.test');

    await owner.post('/api/orgs').send({ name: 'Acme', slug: 'acme', currency: 'EUR' }).expect(201);
    await outsider.post('/api/orgs').send({ name: 'Rival', slug: 'rival' }).expect(201);

    for (const [a, email, role] of [[manager, 'manager@e2e.test', 'MANAGER'], [member, 'member@e2e.test', 'MEMBER']] as const) {
      const inv = await owner.post('/api/orgs/acme/invitations').send({ email, role }).expect(201);
      await a.post('/api/invitations/accept').send({ token: inv.body.token }).expect(200);
    }

    travelId = (await owner.post('/api/orgs/acme/categories').send({ name: 'Travel', maxAmount: '500.00', requiresReceipt: true }).expect(201)).body.id;
    mealsId = (await owner.post('/api/orgs/acme/categories').send({ name: 'Meals', maxAmount: '80', requiresReceipt: false }).expect(201)).body.id;
  });

  afterAll(async () => {
    await app.close();
  });

  const today = () => new Date().toISOString().slice(0, 10);
  const newExpense = (a: ReturnType<typeof agent>, body: Record<string, unknown>) =>
    a.post('/api/orgs/acme/expenses').send({ spentOn: today(), merchant: 'Test merchant', ...body });

  it('reports session state without a 401', async () => {
    expect((await request(app.getHttpServer()).get('/api/auth/session').expect(200)).body).toEqual({ authenticated: false });
    expect((await owner.get('/api/auth/session').expect(200)).body).toEqual({ authenticated: true });
  });

  it('rejects unauthenticated requests', async () => {
    await request(app.getHttpServer()).get('/api/orgs/acme').expect(401);
  });

  it('returns the caller role and permissions for an org', async () => {
    const res = await manager.get('/api/orgs/acme').expect(200);
    expect(res.body.role).toBe('MANAGER');
    expect(res.body.permissions).toContain('expense:approve');
    expect(res.body.permissions).not.toContain('member:invite');
  });

  it('enforces policy on submit, then routes over-limit expenses to an admin', async () => {
    const e = (await newExpense(member, { categoryId: travelId, amount: '650.00' }).expect(201)).body;
    expect(e.amountMinor).toBe(65_000);
    expect(e.currency).toBe('EUR');

    const blocked = await member.post(`/api/orgs/acme/expenses/${e.id}/submit`).expect(422);
    expect(blocked.body.violations).toEqual([{ code: 'RECEIPT_REQUIRED' }]);

    await member.patch(`/api/orgs/acme/expenses/${e.id}`).send({ receiptUrl: 'https://example.com/r.pdf' }).expect(200);
    const submitted = (await member.post(`/api/orgs/acme/expenses/${e.id}/submit`).expect(200)).body;
    expect(submitted.status).toBe('SUBMITTED');
    expect(submitted.needsElevatedApproval).toBe(true);

    const mgr = await manager.post(`/api/orgs/acme/expenses/${e.id}/approve`).expect(403);
    expect(mgr.body.error).toBe('ELEVATED_APPROVAL_REQUIRED');
    expect((await owner.post(`/api/orgs/acme/expenses/${e.id}/approve`).expect(200)).body.status).toBe('APPROVED');

    // Approved expenses are locked for the submitter.
    await member.patch(`/api/orgs/acme/expenses/${e.id}`).send({ merchant: 'Changed' }).expect(409);
  });

  it('blocks members from reviewing and everyone from self-approval', async () => {
    const own = (await newExpense(manager, { categoryId: mealsId, amount: '20' }).expect(201)).body;
    await manager.post(`/api/orgs/acme/expenses/${own.id}/submit`).expect(200);
    expect((await manager.post(`/api/orgs/acme/expenses/${own.id}/approve`).expect(403)).body.error).toBe('SELF_APPROVAL');
    await member.post(`/api/orgs/acme/expenses/${own.id}/approve`).expect(403);
  });

  it('requires a reason to reject and lets the submitter resubmit', async () => {
    const e = (await newExpense(member, { categoryId: mealsId, amount: '30' }).expect(201)).body;
    await member.post(`/api/orgs/acme/expenses/${e.id}/submit`).expect(200);
    await manager.post(`/api/orgs/acme/expenses/${e.id}/reject`).send({}).expect(400);
    const rejected = (await manager.post(`/api/orgs/acme/expenses/${e.id}/reject`).send({ reason: 'Add the attendee names' }).expect(200)).body;
    expect(rejected.rejectionReason).toBe('Add the attendee names');
    await member.patch(`/api/orgs/acme/expenses/${e.id}`).send({ description: 'Lunch with Ana and Li' }).expect(200);
    expect((await member.post(`/api/orgs/acme/expenses/${e.id}/submit`).expect(200)).body.rejectionReason).toBeNull();
  });

  it('lets exactly one of two concurrent approvals win', async () => {
    const e = (await newExpense(member, { categoryId: mealsId, amount: '15' }).expect(201)).body;
    await member.post(`/api/orgs/acme/expenses/${e.id}/submit`).expect(200);
    const results = await Promise.all([
      manager.post(`/api/orgs/acme/expenses/${e.id}/approve`),
      owner.post(`/api/orgs/acme/expenses/${e.id}/approve`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('shows members only their own expenses', async () => {
    const res = await member.get('/api/orgs/acme/expenses').expect(200);
    expect(res.body.items.length).toBeGreaterThan(0);
    expect(res.body.items.every((e: { submitter: { name: string } }) => e.submitter.name === 'Mina Member')).toBe(true);
    const all = await manager.get('/api/orgs/acme/expenses').expect(200);
    expect(all.body.total).toBeGreaterThan(res.body.total);
  });

  describe('tenant isolation', () => {
    let acmeExpenseId: string;
    beforeAll(async () => {
      acmeExpenseId = (await newExpense(member, { categoryId: mealsId, amount: '12' }).expect(201)).body.id;
    });

    it('hides another organisation entirely', async () => {
      await outsider.get('/api/orgs/acme').expect(404);
      await outsider.get('/api/orgs/acme/expenses').expect(404);
      await outsider.post('/api/orgs/acme/categories').send({ name: 'Hack' }).expect(404);
    });

    it('does not leak an expense through the outsider’s own org', async () => {
      await outsider.get(`/api/orgs/rival/expenses/${acmeExpenseId}`).expect(404);
      await outsider.post(`/api/orgs/rival/expenses/${acmeExpenseId}/approve`).expect(404);
    });

    it('refuses a category from another organisation', async () => {
      const rivalCat = (await outsider.post('/api/orgs/rival/categories').send({ name: 'Rival travel' }).expect(201)).body.id;
      await member.post('/api/orgs/acme/expenses').send({ categoryId: rivalCat, amount: '5', spentOn: today(), merchant: 'x' }).expect(400);
    });
  });

  it('only lets owners and admins grant roles below their own', async () => {
    const members = (await owner.get('/api/orgs/acme/members').expect(200)).body as { user: { id: string; email: string } }[];
    const memberId = members.find((m) => m.user.email === 'member@e2e.test')!.user.id;
    await manager.patch(`/api/orgs/acme/members/${memberId}`).send({ role: 'ADMIN' }).expect(403);
    const ownerId = members.find((m) => m.user.email === 'owner@e2e.test')!.user.id;
    await owner.patch(`/api/orgs/acme/members/${ownerId}`).send({ role: 'MEMBER' }).expect(403);
  });

  it('exports CSV with formula injection neutralised', async () => {
    const e = (await newExpense(member, { categoryId: mealsId, amount: '9.50', merchant: '=HYPERLINK("http://evil")' }).expect(201)).body;
    await member.post(`/api/orgs/acme/expenses/${e.id}/submit`).expect(200);
    const res = await manager.get(`/api/orgs/acme/exports/expenses.csv?from=2000-01-01&to=${today()}`).expect(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.text.split('\r\n')[0]).toBe('Date,Submitter,Email,Category,Merchant,Description,Amount,Currency,Status,Decided by,Rejection reason');
    expect(res.text).toContain(`"'=HYPERLINK(""http://evil"")"`);
    await member.get(`/api/orgs/acme/exports/expenses.csv?from=2000-01-01&to=${today()}`).expect(403);
  });

  it('reports monthly totals by category', async () => {
    const res = await manager.get(`/api/orgs/acme/reports/monthly?month=${today().slice(0, 7)}`).expect(200);
    expect(res.body.totalMinor).toBeGreaterThan(0);
    expect(res.body.byCategory.map((c: { name: string }) => c.name)).toEqual(expect.arrayContaining(['Travel', 'Meals']));
  });

  it('writes an audit trail that admins can read and members cannot', async () => {
    const res = await owner.get('/api/orgs/acme/audit?pageSize=100').expect(200);
    const actions = res.body.items.map((i: { action: string }) => i.action);
    expect(actions).toEqual(expect.arrayContaining(['org.created', 'member.joined', 'expense.submitted', 'expense.approved', 'expense.rejected']));
    await member.get('/api/orgs/acme/audit').expect(403);
  });

  it('rotates refresh tokens and revokes the family when an old one is reused', async () => {
    const a = request.agent(app.getHttpServer());
    const login = await a.post('/api/auth/login').send({ email: 'owner@e2e.test', password: pw }).expect(200);
    const first = refreshCookieFrom(login.headers['set-cookie']);

    const rotated = await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', first).expect(204);
    const second = refreshCookieFrom(rotated.headers['set-cookie']);
    expect(second).not.toEqual(first);

    await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', first).expect(401); // reuse detected
    await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', second).expect(401); // family revoked
  });

  it('returns the same message for unknown email and wrong password', async () => {
    const a = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'nobody@e2e.test', password: pw }).expect(401);
    const b = await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'owner@e2e.test', password: 'wrong-pass-1' }).expect(401);
    expect(a.body).toEqual(b.body);
  });

  it('locks an email after 5 wrong passwords, even when the 6th is right', async () => {
    await signUp('Lena Locked', 'locked@e2e.test');
    const login = (password: string) => request(app.getHttpServer()).post('/api/auth/login').send({ email: 'locked@e2e.test', password });
    for (let i = 0; i < 5; i++) await login('wrong-pass-1').expect(401);
    const blocked = await login(pw).expect(429);
    expect(blocked.body.error).toBe('TOO_MANY_ATTEMPTS');
  });

  it('gives each demo visitor a private workspace', async () => {
    const a = agent();
    const b = agent();
    await a.post('/api/auth/demo').expect(201);
    await b.post('/api/auth/demo').expect(201);
    const orgOf = async (x: ReturnType<typeof agent>) => (await x.get('/api/auth/me').expect(200)).body.memberships[0];
    const mine = await orgOf(a);
    const theirs = await orgOf(b);
    expect(mine.role).toBe('OWNER');
    expect(mine.org.slug).not.toBe(theirs.org.slug);
    await a.get(`/api/orgs/${theirs.org.slug}`).expect(404);

    const submitted = (await a.get(`/api/orgs/${mine.org.slug}/expenses?status=SUBMITTED`).expect(200)).body;
    expect(submitted.total).toBe(2);
    await a.post(`/api/orgs/${mine.org.slug}/expenses/${submitted.items[0].id}/approve`).expect(200);
  });

  it('removes expired demos and nothing else', async () => {
    const visitor = agent();
    const { user } = (await visitor.post('/api/auth/demo').expect(201)).body;
    const { slug } = (await visitor.get('/api/auth/me').expect(200)).body.memberships[0].org;
    const old = new Date(Date.now() - 25 * 60 * 60_000);
    await prisma.user.updateMany({ where: { memberships: { some: { org: { slug } } } }, data: { createdAt: old } });
    await prisma.user.updateMany({ where: { email: 'owner@e2e.test' }, data: { createdAt: old } });

    await agent().post('/api/auth/demo').expect(201);
    expect(await prisma.organization.findUnique({ where: { slug } })).toBeNull();
    expect(await prisma.user.findUnique({ where: { id: user.id } })).toBeNull();
    await owner.get('/api/orgs/acme').expect(200);
  });

  it('refuses writes from another site', async () => {
    const res = await owner.post('/api/orgs').set('Origin', 'https://evil.example').send({ name: 'Evil', slug: 'evil-org' }).expect(403);
    expect(res.body.error).toBe('BAD_ORIGIN');
    await owner.post('/api/orgs').set('Sec-Fetch-Site', 'cross-site').send({ name: 'Evil', slug: 'evil-org' }).expect(403);
    await owner.get('/api/auth/me').set('Origin', 'https://evil.example').expect(200); // reads are not blocked; CORS keeps the response from the other site
  });

  it('rejects tokens signed with another secret and amounts that would overflow', async () => {
    const forged = await new JwtService({ secret: 'some-other-secret-that-is-at-least-32-chars' }).signAsync({ sub: 'x', email: 'x@e2e.test' }, { issuer: 'spendwise' });
    await request(app.getHttpServer()).get('/api/auth/me').set('Authorization', `Bearer ${forged}`).expect(401);
    await newExpense(member, { categoryId: mealsId, amount: '999999999.99' }).expect(400);
  });
});

function refreshCookieFrom(setCookie: string | string[] | undefined): string {
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const c = list.find((s) => s.startsWith('sw_refresh='));
  if (!c) throw new Error('no refresh cookie set');
  return c.split(';')[0]!;
}
