import { useEffect, useRef, useState } from 'react';
import { useData } from '../DataContext.jsx';
import { monthLabel, shiftMonth, todayIn, monthOf, STATUS_COLORS } from '../lib/budget.js';
import { supabase } from '../lib/supabase.js';

export function MonthPicker() {
  const { month, setMonth, tz } = useData();
  const current = monthOf(todayIn(tz));
  return (
    <div className="month-picker">
      <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month">‹</button>
      <span>{monthLabel(month)}</span>
      <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= current} aria-label="Next month">›</button>
    </div>
  );
}

export function Bell() {
  const { notifications, setNotifications, user } = useData();
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const unread = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const toggle = async () => {
    setOpen((o) => !o);
    if (!open && unread) {
      setNotifications((ns) => ns.map((n) => ({ ...n, read: true })));
      await supabase.from('notifications').update({ read: true }).eq('user_id', user.id).eq('read', false);
    }
  };

  return (
    <div className="bell" ref={ref}>
      <button className="icon-btn" onClick={toggle} aria-label="Notifications">
        🔔{unread > 0 && <span className="badge">{unread}</span>}
      </button>
      {open && (
        <div className="dropdown">
          <div className="dropdown-head">Notifications</div>
          {notifications.length === 0 && <p className="muted pad">No updates yet. They'll show up here on your schedule.</p>}
          {notifications.map((n) => (
            <div key={n.id} className="notif" style={{ borderLeftColor: STATUS_COLORS[n.level] }}>
              <strong>{n.title}</strong>
              <p>{n.body}</p>
              <small className="muted">{new Date(n.created_at).toLocaleString()}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
