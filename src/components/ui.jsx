import React, { useCallback, useEffect, useRef, useState } from 'react';

export function useToasts() {
  const [toasts, setToasts] = useState([]);
  const toast = useCallback((text, kind = 'ok') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);
  return { toasts, toast };
}

export function Toasts({ toasts }) {
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>
      ))}
    </div>
  );
}

export function Modal({ title, subtitle, onClose, children, footer, wide }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && closeRef.current();
    document.addEventListener('keydown', onKey);
    ref.current?.querySelector('input:not([disabled]), textarea, select, button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''} ${wide === 'x' ? 'xwide' : ''}`} ref={ref} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, full }) {
  return (
    <label className={`field ${full ? 'full' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Confirm({ title, text, confirmLabel = 'Delete', onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button
            className="btn danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try { await onConfirm(); onClose(); } catch { setBusy(false); }
            }}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </>
      }
    >
      <p>{text}</p>
    </Modal>
  );
}

// Collapsible block on the project page. Which blocks are collapsed is remembered per project in this browser.
const COLLAPSED_KEY = (projectId) => `report-os:sections-collapsed:${projectId}`;
function readCollapsed(projectId) {
  try { return JSON.parse(localStorage.getItem(COLLAPSED_KEY(projectId)) || '[]'); } catch { return []; }
}
function writeCollapsed(projectId, id, collapsed) {
  try {
    const rest = readCollapsed(projectId).filter((x) => x !== id);
    localStorage.setItem(COLLAPSED_KEY(projectId), JSON.stringify(collapsed ? [...rest, id] : rest));
  } catch { /* storage unavailable */ }
}

export function CollapsibleSection({ projectId, id, title, count, actions, children }) {
  const [collapsed, setCollapsed] = useState(() => readCollapsed(projectId).includes(id));
  useEffect(() => { setCollapsed(readCollapsed(projectId).includes(id)); }, [projectId, id]);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    writeCollapsed(projectId, id, next);
  };
  const bodyId = `section-body-${id}`;
  return (
    <section className={`section collapsible ${collapsed ? 'is-collapsed' : ''}`}>
      <div className="section-head">
        <h2>
          <button type="button" className="section-toggle" aria-expanded={!collapsed} aria-controls={bodyId} onClick={toggle}>
            <span className="section-chevron" aria-hidden="true">▾</span>
            {title}
            {count != null && <span className="count">{count}</span>}
          </button>
        </h2>
        {!collapsed && actions && <div className="actions">{actions}</div>}
      </div>
      <div id={bodyId} hidden={collapsed}>{!collapsed && children}</div>
    </section>
  );
}

export const STATUS = {
  draft: { label: 'Draft', cls: 'neutral' },
  active: { label: 'Active', cls: 'good' },
  paused: { label: 'Paused', cls: 'warn' },
  archived: { label: 'Archived', cls: 'neutral' },
};

export const StatusPill = ({ status }) => {
  const s = STATUS[status] || STATUS.draft;
  return <span className={`pill ${s.cls}`}>{s.label}</span>;
};

export const Monogram = ({ text, category }) => (
  <span className={`mono-badge cat-${category || 'generic'}`} aria-hidden="true">
    {text.replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
  </span>
);

export const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const fmtTime = (d) =>
  d ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : '';

export const Logo = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo">
    <rect width="32" height="32" rx="7" fill="var(--accent)" />
    <path d="M8 22V14M14 22V9M20 22v-6M26 22V12" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
