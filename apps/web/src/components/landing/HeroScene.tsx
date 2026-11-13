'use client';

import dynamic from 'next/dynamic';
import { DEMO_RECEIPTS } from './content';
import { Receipt } from './Receipt';
import s from './landing.module.css';

/** Shown while the interactive scene loads, and wherever JavaScript is off. Same footprint, so no layout shift. */
function StaticScene() {
  return (
    <div className={`${s.scene} ${s.sceneStatic}`} aria-hidden="true">
      <div className={s.stage}>
        {DEMO_RECEIPTS.slice(0, 3).map((r, i) => (
          <div key={r.id} className={s.sceneItem} data-index={i}>
            <Receipt receipt={r} stamped={r.status === 'approved'} />
          </div>
        ))}
      </div>
    </div>
  );
}

const ReceiptScene = dynamic(() => import('./ReceiptScene'), { ssr: false, loading: StaticScene });

export function HeroScene() {
  return <ReceiptScene />;
}
