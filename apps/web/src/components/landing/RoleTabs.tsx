'use client';

import { useRef, useState, type KeyboardEvent } from 'react';
import type { Role } from '@spendwise/domain';
import s from './landing.module.css';

export interface RoleSummary {
  role: Role;
  who: string;
  story: string;
  can: string[];
  cannot: string[];
}

const NAME: Record<Role, string> = { MEMBER: 'Member', MANAGER: 'Manager', ADMIN: 'Admin', OWNER: 'Owner' };

/** WAI-ARIA tabs: arrow keys move between roles, Home/End jump to the ends. */
export function RoleTabs({ roles }: { roles: RoleSummary[] }) {
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent) => {
    const last = roles.length - 1;
    const next = e.key === 'ArrowRight' ? (active === last ? 0 : active + 1)
      : e.key === 'ArrowLeft' ? (active === 0 ? last : active - 1)
      : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (next === null) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };

  const current = roles[active]!;
  return (
    <div className={s.roleTabs}>
      <div role="tablist" aria-label="Roles" className={s.tabList} onKeyDown={onKeyDown}>
        {roles.map((r, i) => (
          <button
            key={r.role}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            role="tab"
            id={`role-tab-${r.role}`}
            aria-selected={i === active}
            aria-controls={`role-panel-${r.role}`}
            tabIndex={i === active ? 0 : -1}
            className={s.tab}
            onClick={() => setActive(i)}
          >
            <span className={s.tabName}>{NAME[r.role]}</span>
            <span className={s.tabWho}>{r.who}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`role-panel-${current.role}`} aria-labelledby={`role-tab-${current.role}`} className={s.tabPanel} tabIndex={0}>
        <p className={s.tabStory}>{current.story}</p>
        <p className={s.canHead}>What a {NAME[current.role].toLowerCase()} can do</p>
        <ul className={s.canList}>
          {current.can.map((c) => <li key={c}>{c}</li>)}
          {current.cannot.map((c) => (
            <li key={c} data-allowed="false"><span className={s.srOnly}>Not allowed: </span>{c}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
