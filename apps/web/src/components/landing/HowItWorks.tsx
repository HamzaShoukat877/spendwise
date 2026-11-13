'use client';

import { useEffect, useRef, useState } from 'react';
import { STEPS } from './content';
import s from './landing.module.css';

const STATE_LABEL = ['Draft', 'Submitted', 'Approved', 'Reimbursed'];
const CHECKS = ['Receipt attached', 'Dated within 90 days', 'Under the €500 travel limit'];

/**
 * Scroll story: a single receipt stays pinned while the steps scroll past, and changes state
 * (and pose in 3D) as each step reaches the middle of the viewport.
 */
export function HowItWorks() {
  const [active, setActive] = useState(0);
  const stepRefs = useRef<(HTMLLIElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.step));
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <div className={s.howGrid}>
      <div className={s.howStickyWrap}>
        <div className={s.howSticky} data-step={active} aria-live="polite">
          <div className={s.howReceipt}>
            <div className={s.howPaper}>
              <p className={s.receiptMerchant}>Lufthansa</p>
              <p className={s.receiptMeta}>10 Nov 2026<span>Travel</span></p>
              <p className={s.receiptTotal}><span>Total</span><span>€234.50</span></p>
              <ul className={s.howChecks}>
                {CHECKS.map((c) => <li key={c}>{c}</li>)}
              </ul>
              <p className={s.howState}>
                <span className={s.srOnly}>Status: </span>
                {STATE_LABEL[active]}
              </p>
              <p className={s.howApprover}>Approved by Sara Malik</p>
              <span className={s.stamp} aria-hidden="true">Approved</span>
              <span className={s.howPaid} aria-hidden="true">Paid</span>
            </div>
          </div>
          <ol className={s.howTrack} aria-hidden="true">
            {STATE_LABEL.map((l, i) => (
              <li key={l} data-done={i <= active}>{l}</li>
            ))}
          </ol>
        </div>
      </div>
      <ol className={s.howSteps}>
        {STEPS.map((step, i) => (
          <li
            key={step.title}
            data-step={i}
            data-active={i === active}
            ref={(el) => {
              stepRefs.current[i] = el;
            }}
            className={s.howStep}
          >
            <span className={s.howNum} aria-hidden="true">{i + 1}</span>
            <h3 className={s.h3}>{step.title}</h3>
            <p className={s.body}>{step.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
