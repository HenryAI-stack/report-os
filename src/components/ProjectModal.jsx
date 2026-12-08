import React, { useState } from 'react';
import { Field, Modal, STATUS } from './ui.jsx';
import { slug } from '../lib/catalog.js';
import { WEEKDAYS, ordinal, weeklyDay, monthlyDay, shownTime } from '../lib/schedule.js';

const splitList = (s) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export default function ProjectModal({ project, user, existingIds = [], onClose, onSave }) {
  const editing = !!project;
  const [f, setF] = useState(() => ({
    name: project?.name || '',
    description: project?.description || '',
    owner: project?.owner || user.email,
    status: project?.status || 'draft',
    schedule: project?.schedule || 'weekly',
    weeklyDay: weeklyDay(project),
    monthlyDay: monthlyDay(project),
    reportTime: shownTime(project),
    recipients: (project?.recipients || [user.email]).join(', '),
    tags: (project?.tags || []).join(', '),
  }));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const recipients = splitList(f.recipients);
    const bad = recipients.find((r) => !emailOk(r));
    if (bad) return setErr(`“${bad}” is not a valid email address.`);

    let id = project?.id;
    if (!id) {
      const base = slug(f.name);
      id = base;
      for (let n = 2; existingIds.includes(id); n++) id = `${base}-${n}`;
    }
    const now = new Date().toISOString();
    setBusy(true);
    try {
      await onSave({
        apis: [], kpis: [], charts: [],
        ...project,
        id,
        name: f.name.trim(),
        description: f.description.trim(),
        owner: f.owner.trim(),
        status: f.status,
        schedule: f.schedule,
        weeklyDay: Number(f.weeklyDay),
        monthlyDay: Number(f.monthlyDay),
        reportTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(f.reportTime) ? f.reportTime : shownTime(project),
        recipients,
        tags: splitList(f.tags),
        createdAt: project?.createdAt || now,
      });
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };

  return (
    <Modal
      title={editing ? 'Edit project' : 'New project'}
      subtitle={editing ? null : 'You can add API connections right after creating it.'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" type="button" onClick={onClose}>Cancel</button>
          <button className="btn primary" form="project-form" disabled={busy || !f.name.trim()}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create project'}
          </button>
        </>
      }
    >
      <form id="project-form" className="form-grid" onSubmit={submit}>
        <Field label="Project name" full>
          <input className="input" value={f.name} onChange={set('name')} placeholder="e.g. OPS service health Q1" required maxLength={80} />
        </Field>
        <Field label="Description / requirement" full>
          <textarea className="input" rows={3} value={f.description} onChange={set('description')} placeholder="What should this project measure and for whom?" />
        </Field>
        <Field label="Owner">
          <input className="input" value={f.owner} onChange={set('owner')} />
        </Field>
        <Field label="Status">
          <select className="input" value={f.status} onChange={set('status')}>
            {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Field>
        <Field label="Report schedule" hint="Used once reports are set up.">
          <select className="input" value={f.schedule} onChange={set('schedule')}>
            <option value="manual">Manual only</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
        </Field>
        {f.schedule === 'weekly' && (
          <Field label="Report day" hint="Covers the last finished week (Mon–Sun).">
            <select className="input" value={f.weeklyDay} onChange={set('weeklyDay')}>
              {WEEKDAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
            </select>
          </Field>
        )}
        {f.schedule === 'monthly' && (
          <Field label="Report day" hint="Covers the last finished month.">
            <select className="input" value={f.monthlyDay} onChange={set('monthlyDay')}>
              {Array.from({ length: 28 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{ordinal(n)} of the month</option>)}
            </select>
          </Field>
        )}
        {f.schedule !== 'manual' && (
          <Field label="Report time" hint="Warsaw time. GitHub can start a few minutes late.">
            <input className="input" type="time" value={f.reportTime} onChange={set('reportTime')} required />
          </Field>
        )}
        <Field label="Tags" hint="Comma separated">
          <input className="input" value={f.tags} onChange={set('tags')} placeholder="ops, quarterly" />
        </Field>
        <Field label="Report recipients" hint="Comma separated email addresses" full>
          <input className="input" value={f.recipients} onChange={set('recipients')} />
        </Field>
        {err && <p className="error-text full">{err}</p>}
      </form>
    </Modal>
  );
}
