import Link from 'next/link';
import { permissionsFor, ROLES, type Permission, type Role } from '@spendwise/domain';
import { FAQ, SITE } from './content';
import { HeroScene } from './HeroScene';
import { HowItWorks } from './HowItWorks';
import { RoleTabs, type RoleSummary } from './RoleTabs';
import s from './landing.module.css';

export function Hero() {
  return (
    <section className={s.hero} aria-labelledby="hero-title">
      <div className={s.heroGrid}>
        <div className={s.heroCopy}>
          <h1 id="hero-title" className={s.heroTitle}>
            Every expense, approved by the right&nbsp;person.
          </h1>
          <p className={s.heroLead}>
            Spendwise is open-source expense approval software for small teams. People file an expense in a minute,
            managers approve within the limits you set, and finance gets an audit trail and a CSV that drops straight
            into the books.
          </p>
          <div className={s.heroCtas}>
            <Link href="/register" className={s.btnPrimary}>Create a free workspace</Link>
            <a href="#how-it-works" className={s.btnGhost}>See how approvals work</a>
          </div>
          <p className={s.heroNote}>
            MIT licensed. Runs on your own server with Docker and PostgreSQL.
          </p>
        </div>
        <div className={s.heroVisual}>
          <HeroScene />
        </div>
      </div>
    </section>
  );
}

export function Problem() {
  return (
    <section className={s.problem} aria-labelledby="problem-title">
      <div className={s.container}>
        <div className={s.problemGrid}>
          <div>
            <h2 id="problem-title" className={s.h2}>Expenses shouldn’t live in a chat thread.</h2>
            <p className={s.body}>
              In most small teams, an expense is a photo in a group chat, a “can you approve this?” and a spreadsheet
              someone updates at month end. Nobody knows what is still waiting, who said yes, or whether the hotel was
              over budget.
            </p>
            <p className={s.body}>
              Spendwise gives every expense one record with a status, a policy check and a named approver, so the
              answer to “where is my reimbursement?” is on screen instead of in someone’s inbox.
            </p>
          </div>
          <figure className={s.contrast}>
            <div className={s.chat} aria-label="Before: an expense request lost in a chat">
              <p className={s.chatBubble}>Can someone approve my Berlin hotel? 640 €</p>
              <p className={`${s.chatBubble} ${s.chatBubbleMe}`}>Is that within the travel budget?</p>
              <p className={s.chatBubble}>Not sure, I think so 🤷</p>
              <p className={s.chatLost}>3 days later, still no answer</p>
            </div>
            <div className={s.record} aria-label="After: the same expense as a Spendwise record">
              <p className={s.recordTitle}>Marriott Berlin <span>€640.00</span></p>
              <ul>
                <li data-ok="true">Receipt attached</li>
                <li data-ok="true">Dated within 90 days</li>
                <li data-ok="false">Over the €500 travel limit, routed to an admin</li>
              </ul>
              <p className={s.recordFoot}>Waiting for Daniel Weber (admin) since 11 Nov</p>
            </div>
            <figcaption className={s.srOnly}>The same hotel expense, before and after Spendwise.</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

export function Features() {
  return (
    <section id="features" className={s.features} aria-labelledby="features-title">
      <div className={s.container}>
        <h2 id="features-title" className={s.h2}>What your team gets</h2>
        <p className={s.sectionLead}>Five things that replace the chat thread and the month-end spreadsheet. Hover, tap or tab to a row to see it work.</p>
        <ol className={s.ledger}>
          <li className={s.ledgerRow} tabIndex={0}>
            <div>
              <h3 className={s.h3}>Category limits that route themselves</h3>
              <p className={s.body}>Set how much a manager may approve for each category and whether a receipt is required. Anything above the limit goes to an admin automatically.</p>
            </div>
            <div className={s.demoLimit} aria-hidden="true">
              <div className={s.meter}>
                <span className={s.meterFill} />
                <span className={s.meterLimit}><span>Limit €500</span></span>
              </div>
              <p className={s.demoLimitLabel}>
                <span data-when="rest">€420, a manager can approve</span>
                <span data-when="active">€640, needs an admin</span>
              </p>
            </div>
          </li>
          <li className={s.ledgerRow} tabIndex={0}>
            <div>
              <h3 className={s.h3}>Nobody approves their own expense</h3>
              <p className={s.body}>The rule holds for every role, owners included. Two people approving at the same moment can’t both succeed: one wins, the other is told it already changed.</p>
            </div>
            <div className={s.demoSelf} aria-hidden="true">
              <p>Sara Malik, your own expense</p>
              <span className={s.demoButton}>Approve</span>
              <p className={s.demoSelfReason}>You cannot review your own expense</p>
            </div>
          </li>
          <li className={s.ledgerRow} tabIndex={0}>
            <div>
              <h3 className={s.h3}>An audit log you can’t edit</h3>
              <p className={s.body}>Every submission, approval, rejection, role change and invitation is written in the same transaction as the change itself, with who did it and when.</p>
            </div>
            <ul className={s.demoAudit} aria-hidden="true">
              <li>Bilal Ahmed submitted an expense</li>
              <li>Sara Malik rejected: “Add the attendee names”</li>
              <li>Bilal Ahmed submitted an expense</li>
              <li className={s.demoAuditNew}>Sara Malik approved an expense</li>
            </ul>
          </li>
          <li className={s.ledgerRow} tabIndex={0}>
            <div>
              <h3 className={s.h3}>Month-end in one export</h3>
              <p className={s.body}>See this month’s spend by category, then download any date range as a CSV for Excel, Google Sheets or your accounting software.</p>
            </div>
            <div className={s.demoBars} aria-hidden="true">
              <span style={{ ['--v' as string]: 0.9 }}><b>Travel</b></span>
              <span style={{ ['--v' as string]: 0.35 }}><b>Software</b></span>
              <span style={{ ['--v' as string]: 0.22 }}><b>Meals</b></span>
              <em>expenses-2026-11.csv</em>
            </div>
          </li>
          <li className={s.ledgerRow} tabIndex={0}>
            <div>
              <h3 className={s.h3}>One login, several companies</h3>
              <p className={s.body}>Run a studio and a side business? Belong to both with a different role in each. Every organisation sees only its own people and expenses.</p>
            </div>
            <ul className={s.demoOrgs} aria-hidden="true">
              <li data-current="true">Acme Studio <small>owner</small></li>
              <li>Harbour Bakery <small>admin</small></li>
              <li>Field Notes Co. <small>member</small></li>
            </ul>
          </li>
        </ol>
      </div>
    </section>
  );
}

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className={s.how} aria-labelledby="how-title">
      <div className={s.container}>
        <h2 id="how-title" className={s.h2}>How an expense moves through Spendwise</h2>
        <p className={s.sectionLead}>Four states, always visible to everyone involved. Scroll to follow one receipt.</p>
        <HowItWorks />
      </div>
    </section>
  );
}

const PERMISSION_TEXT: Partial<Record<Permission, string>> = {
  'expense:create': 'File and submit their own expenses',
  'expense:read-all': 'See every expense in the organisation',
  'expense:approve': 'Approve or reject expenses within category limits',
  'report:read': 'Read monthly reports and export CSV',
  'expense:approve-over-limit': 'Approve expenses above a category limit',
  'expense:reimburse': 'Mark approved expenses as reimbursed',
  'category:manage': 'Create categories and set their limits',
  'member:invite': 'Invite people',
  'member:update-role': 'Change roles below their own',
  'member:remove': 'Remove members',
  'audit:read': 'Read the audit log',
  'org:update': 'Rename the organisation',
};

const ROLE_COPY: Record<Role, { who: string; story: string }> = {
  MEMBER: { who: 'Everyone on the team', story: 'Files an expense from the train, sees exactly what is missing if it bounces, and knows when it has been paid.' },
  MANAGER: { who: 'Team leads', story: 'Gets one queue of expenses to review, with the policy check already done, and can’t accidentally approve something over budget.' },
  ADMIN: { who: 'Finance and operations', story: 'Handles the exceptions, pays people back, keeps categories and limits up to date and exports the month for the accountant.' },
  OWNER: { who: 'Founders', story: 'Everything an admin can do, plus promoting other admins. An organisation always keeps at least one owner.' },
};

export function Roles() {
  // Computed from the same permission matrix the API enforces, so this section can't drift from the product.
  const roles: RoleSummary[] = [...ROLES].reverse().map((role) => ({
    role,
    ...ROLE_COPY[role],
    can: permissionsFor(role).map((p) => PERMISSION_TEXT[p]).filter((t): t is string => !!t),
    cannot: (Object.keys(PERMISSION_TEXT) as Permission[]).filter((p) => !permissionsFor(role).includes(p)).map((p) => PERMISSION_TEXT[p]!),
  }));
  return (
    <section id="roles" className={s.roles} aria-labelledby="roles-title">
      <div className={s.container}>
        <h2 id="roles-title" className={s.h2}>Built for the four people in every approval</h2>
        <p className={s.sectionLead}>Each person sees what their role allows and nothing more. These lists come straight from the permission rules the server enforces.</p>
        <RoleTabs roles={roles} />
      </div>
    </section>
  );
}

export function Showcase() {
  const rows = [
    { m: 'Marriott Berlin', c: 'Travel', by: 'Bilal Ahmed', a: '€640.00', flag: 'Over limit' },
    { m: 'Lufthansa', c: 'Travel', by: 'Bilal Ahmed', a: '€234.50' },
    { m: 'Café Einstein', c: 'Meals', by: 'Bilal Ahmed', a: '€42.00' },
  ];
  return (
    <section className={s.showcase} aria-labelledby="showcase-title">
      <div className={s.container}>
        <h2 id="showcase-title" className={s.h2}>The approvals queue, as your managers see it</h2>
        <p className={s.sectionLead}>Only expenses they’re allowed to decide on. Approve in one click; rejecting asks for a reason the submitter will read.</p>
        <div className={s.frameWrap}>
          <figure className={s.frame}>
            <div className={s.frameBar} aria-hidden="true"><i /><i /><i /><span>spendwise / acme / approvals</span></div>
            <div className={s.frameBody}>
              <p className={s.frameHeading}>2 to review</p>
              <table className={s.queue}>
                <thead>
                  <tr><th scope="col">Merchant</th><th scope="col">Category</th><th scope="col">Submitted by</th><th scope="col">Amount</th><th scope="col"><span className={s.srOnly}>Actions</span></th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.m}>
                      <td>{r.m}{r.flag && <small>{r.flag}: needs an admin</small>}</td>
                      <td>{r.c}</td>
                      <td>{r.by}</td>
                      <td className={s.num}>{r.a}</td>
                      <td>{r.flag ? <span className={s.queueMuted}>Admin only</span> : <span className={s.queueActions}><span>Approve</span><span>Reject</span></span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <figcaption className={s.srOnly}>A recreation of the Spendwise approvals screen for a manager, with one over-limit expense reserved for an admin.</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

export function OpenSource() {
  const items = [
    { t: 'Your server, your data', d: 'One Docker Compose file starts PostgreSQL, the API and the web app. Expense data never leaves your database.' },
    { t: 'CSV into any accounting tool', d: 'Exports open cleanly in Excel and Google Sheets and import into most bookkeeping software.' },
    { t: 'MIT licensed, readable code', d: 'NestJS, Next.js and Prisma, with the approval rules in one small package you can read in ten minutes.' },
  ];
  return (
    <section className={s.open} aria-labelledby="open-title">
      <div className={s.container}>
        <div className={s.openGrid}>
          <div>
            <h2 id="open-title" className={s.h2}>Open source and self-hosted</h2>
            <p className={s.body}>No per-seat pricing and no vendor holding your financial records. Read the code, run it yourself, change the rules if your company needs to.</p>
            <a className={s.btnSecondary} href={SITE.repoUrl} rel="noopener" target="_blank">View the code on GitHub</a>
          </div>
          <dl className={s.openList}>
            {items.map((i) => (
              <div key={i.t}>
                <dt>{i.t}</dt>
                <dd>{i.d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

export function Faq() {
  return (
    <section id="faq" className={s.faq} aria-labelledby="faq-title">
      <div className={`${s.container} ${s.faqGrid}`}>
        <h2 id="faq-title" className={s.h2}>Questions teams ask before switching</h2>
        <div className={s.faqList}>
          {FAQ.map((f) => (
            <details key={f.q} className={s.faqItem}>
              <summary><h3 className={s.faqQ}>{f.q}</h3></summary>
              <p className={s.body}>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className={s.final} aria-labelledby="final-title">
      <div className={s.container}>
        <h2 id="final-title" className={s.finalTitle}>Set up your first approval policy in five minutes.</h2>
        <p className={s.finalLead}>Create a workspace, add a category with a limit, invite one manager. That’s the whole setup.</p>
        <div className={s.heroCtas}>
          <Link href="/register" className={s.btnPrimary}>Create a free workspace</Link>
          <Link href="/login" className={s.btnGhost}>Sign in</Link>
        </div>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer className={s.footer}>
      <div className={`${s.container} ${s.footerGrid}`}>
        <div>
          <p className={s.footerBrand}>Spendwise</p>
          <p className={s.footerNote}>Open-source expense approval software for small teams.</p>
        </div>
        <nav aria-label="Product">
          <p className={s.footerHead}>Product</p>
          <ul>
            <li><a href="#features">Features</a></li>
            <li><a href="#how-it-works">How it works</a></li>
            <li><a href="#roles">Roles and permissions</a></li>
            <li><a href="#faq">FAQ</a></li>
          </ul>
        </nav>
        <nav aria-label="Account">
          <p className={s.footerHead}>Account</p>
          <ul>
            <li><Link href="/register">Create a workspace</Link></li>
            <li><Link href="/login">Sign in</Link></li>
          </ul>
        </nav>
        <nav aria-label="Project">
          <p className={s.footerHead}>Project</p>
          <ul>
            <li><a href={SITE.repoUrl} rel="noopener" target="_blank">Source code</a></li>
            <li><a href={`${SITE.repoUrl}/blob/main/LICENSE`} rel="noopener" target="_blank">MIT licence</a></li>
            <li><a href={`${SITE.repoUrl}#getting-started`} rel="noopener" target="_blank">Self-hosting guide</a></li>
          </ul>
        </nav>
      </div>
      <p className={`${s.container} ${s.footerSmall}`}>© {new Date().getFullYear()} Spendwise. Built by Hamza Shoukat.</p>
    </footer>
  );
}
