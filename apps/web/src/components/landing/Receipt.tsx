import type { CSSProperties } from 'react';
import type { DemoReceipt } from './content';
import s from './landing.module.css';

const STATUS_TEXT: Record<DemoReceipt['status'], string> = {
  draft: 'Draft',
  submitted: 'Waiting for review',
  approved: 'Approved',
  'over-limit': 'Over limit, needs an admin',
};

/**
 * A thermal-paper receipt, the core object of the brand. Pure markup, so it renders on the
 * server and inside the 3D scene alike. The scene sets --shade and --spec-x/--spec-y to light it.
 */
export function Receipt({ receipt, stamped, className, style }: { receipt: DemoReceipt; stamped?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <div className={`${s.receipt} ${className ?? ''}`} style={style} data-status={receipt.status}>
      <div className={s.receiptPaper}>
        <p className={s.receiptMerchant}>{receipt.merchant}</p>
        <p className={s.receiptMeta}>
          {receipt.date}
          <span>{receipt.category}</span>
        </p>
        <dl className={s.receiptLines}>
          {receipt.lines.map(([label, amount]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{amount}</dd>
            </div>
          ))}
        </dl>
        <p className={s.receiptTotal}>
          <span>Total</span>
          <span>{receipt.total}</span>
        </p>
        <p className={s.receiptStatus}>{STATUS_TEXT[receipt.status]}</p>
        {stamped && (
          <span className={s.stamp} aria-hidden="true">
            Approved
          </span>
        )}
      </div>
      <span className={s.receiptLight} aria-hidden="true" />
    </div>
  );
}
