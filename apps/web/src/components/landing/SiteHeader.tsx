'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SITE } from './content';
import s from './landing.module.css';

const LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#roles', label: 'Roles' },
  { href: '#faq', label: 'FAQ' },
];

/** Sticky header. Shows "Open Spendwise" instead of the sign-in pair when a session cookie works. */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    fetch('/api/auth/session', { credentials: 'same-origin', signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { authenticated: false }))
      .then((b: { authenticated?: boolean }) => setSignedIn(b.authenticated === true))
      .catch(() => undefined);
    return () => ctrl.abort();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className={s.header} data-open={open}>
      <div className={s.headerInner}>
        <Link href="/" className={s.wordmark} aria-label="Spendwise home">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M5 3h14v17l-2.33-1.5L14.33 20 12 18.5 9.67 20l-2.34-1.5L5 20z" fill="currentColor" opacity=".18" />
            <path d="M5 3h14v17l-2.33-1.5L14.33 20 12 18.5 9.67 20l-2.34-1.5L5 20zM8.5 8h7M8.5 11.5h7M8.5 15h4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
          Spendwise
        </Link>
        <nav aria-label="Main" className={s.nav} id="site-nav">
          <ul>
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} onClick={() => setOpen(false)}>{l.label}</a>
              </li>
            ))}
            <li>
              <a href={SITE.repoUrl} rel="noopener" target="_blank">GitHub</a>
            </li>
          </ul>
          <div className={s.navActions}>
            {signedIn ? (
              <Link className={s.btnPrimary} href="/app">Open Spendwise</Link>
            ) : (
              <>
                <Link className={s.navSignIn} href="/login">Sign in</Link>
                <Link className={s.btnPrimary} href="/register">Create a workspace</Link>
              </>
            )}
          </div>
        </nav>
        <button className={s.menuButton} aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen((o) => !o)}>
          <span className={s.srOnly}>{open ? 'Close menu' : 'Open menu'}</span>
          <span aria-hidden="true" className={s.menuIcon} />
        </button>
      </div>
    </header>
  );
}
