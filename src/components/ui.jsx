import { STATUS_COLORS, STATUS_LABEL, fmt } from '../lib/budget.js';
import { iconFor } from '../lib/categories.js';

export const StatusPill = ({ status }) => (
  <span className={`pill pill-${status}`}>{STATUS_LABEL[status]}</span>
);

export const Dot = ({ status }) => <i className="dot" style={{ background: STATUS_COLORS[status] }} />;

export function ProgressBar({ spent, limit, status }) {
  const pct = limit ? Math.min(100, (spent / limit) * 100) : 0;
  return (
    <div className="bar">
      <div className="bar-fill" style={{ width: `${limit ? pct : 100}%`, background: STATUS_COLORS[status], opacity: limit ? 1 : 0.35 }} />
    </div>
  );
}

export function CategoryRow({ c, onClick }) {
  return (
    <div className="cat-row" onClick={onClick}>
      <div className="cat-row-top">
        <span className="cat-name"><span className="cat-icon">{iconFor(c.category)}</span>{c.category}</span>
        <span className="cat-amt">
          <b>{fmt(c.spent)}</b>
          {c.limit ? <span className="muted"> / {fmt(c.limit, { cents: false })}</span> : <span className="muted"> · no budget</span>}
        </span>
      </div>
      <ProgressBar spent={c.spent} limit={c.limit} status={c.status} />
      {c.limit > 0 && (
        <div className="cat-row-sub">
          <span style={{ color: STATUS_COLORS[c.status] }}>{c.pct}% · {STATUS_LABEL[c.status]}</span>
          <span className="muted">{c.remaining >= 0 ? `${fmt(c.remaining)} left` : `${fmt(-c.remaining)} over`}</span>
        </div>
      )}
    </div>
  );
}

export function Ring({ pct, status, size = 168, children }) {
  const stroke = 14, r = (size - stroke) / 2, circ = 2 * Math.PI * r;
  const shown = Math.min(100, pct || 0);
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--track)" strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={STATUS_COLORS[status]} strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={circ * (1 - shown / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

export const Empty = ({ title, children, action }) => (
  <div className="empty">
    <h3>{title}</h3>
    <p className="muted">{children}</p>
    {action}
  </div>
);
