import React, { useMemo, useState } from 'react';
import { Field, Modal } from './ui.jsx';
import { defaultOptions, templateById, templatesFor } from '../lib/kpis.js';
import { slug } from '../lib/catalog.js';

export default function KpiModal({ project, existing, api, onClose, onSaved }) {
  const sources = project.apis.filter((a) => templatesFor(a.type).length);
  const [apiId, setApiId] = useState(existing?.apiId || sources[0]?.id || '');
  const source = sources.find((a) => a.id === apiId);
  const [templateId, setTemplateId] = useState(existing?.template || null);
  const template = source && templateId ? templateById(source.type, templateId) : null;
  const [name, setName] = useState(existing?.name || '');
  const [options, setOptions] = useState(existing?.options || {});
  const [chart, setChart] = useState(existing?.chart || null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const pick = (t) => {
    setTemplateId(t.id);
    setName((n) => n || t.name);
    setOptions(defaultOptions(t));
    setChart(t.charts[0].id);
  };
  const setOpt = (k, v) => setOptions((o) => ({ ...o, [k]: v }));
  const toggleChip = (k, v) => setOptions((o) => {
    const cur = Array.isArray(o[k]) ? o[k] : [];
    return { ...o, [k]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
  });

  const kpiId = useMemo(() => {
    if (existing) return existing.id;
    const base = slug(name || templateId || 'kpi');
    let id = base;
    for (let n = 2; (project.kpis || []).some((k) => k.id === id); n++) id = `${base}-${n}`;
    return id;
  }, [existing, name, templateId, project.kpis]);

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    if (template?.id === 'weekly-coverage' && Number(options.warn) > Number(options.target)) return setErr('The amber threshold must not be above the green threshold.');
    if (template?.id === 'lm-acknowledgement' && Number(options.warnRate) > Number(options.targetRate)) return setErr('The amber threshold must not be above the green threshold.');
    if (['lm-resolve-time', 'sn-mi-resolve'].includes(template?.id) && Number(options.warnHours) < Number(options.targetHours)) return setErr('The amber limit must not be below the green limit.');
    if (['sn-mi-triage', 'sn-mi-decision', 'sn-mi-propose'].includes(template?.id) && Number(options.warnMinutes) < Number(options.targetMinutes)) return setErr('The amber limit must not be below the green limit.');
    if (template?.options.some((x) => x.key === 'severities') && !(options.severities || []).length) return setErr('Select at least one severity.');
    if (template?.id === 'utilization') {
      const [aLo, gLo, gHi, aHi] = ['amberMin', 'greenMin', 'greenMax', 'amberMax'].map((k) => Number(options[k]));
      if (!(aLo <= gLo && gLo <= gHi && gHi <= aHi)) return setErr('Thresholds must be in order: amber from ≤ green from ≤ green up to ≤ amber up to.');
    }
    const now = new Date().toISOString();
    const kpi = {
      id: kpiId, name: name.trim() || template.name, template: template.id, apiId,
      options: Object.fromEntries(Object.entries(options).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length))),
      chart, createdAt: existing?.createdAt || now, updatedAt: now,
      ...(existing?.starred ? { starred: true } : {}), // the star (PowerPoint slides) stays when the KPI is edited
    };
    const kpis = existing ? project.kpis.map((k) => (k.id === existing.id ? kpi : k)) : [...(project.kpis || []), kpi];
    setBusy(true);
    try {
      const saved = await api.save({ ...project, kpis }, existing ? `Updated “${kpi.name}”` : `Added KPI “${kpi.name}”`);
      onClose();
      onSaved?.(saved);
    } catch (ex) {
      setErr(ex.message);
      setBusy(false);
    }
  };

  if (!sources.length) {
    return (
      <Modal title="Add KPI" onClose={onClose} footer={<button className="btn primary" onClick={onClose}>OK</button>}>
        <p>KPIs need a connection that report-os can calculate from. Add a <strong>PeopleOS</strong>, <strong>LogicMonitor</strong> or <strong>ServiceNow Major Incidents</strong> connection to this project first — more sources will follow.</p>
      </Modal>
    );
  }

  return (
    <Modal
      title={existing ? `Edit ${existing.name}` : 'Add KPI'}
      subtitle={template ? template.description : 'Choose what to measure.'}
      onClose={onClose}
      wide
      footer={
        <>
          {!existing && template && <button type="button" className="btn ghost left" onClick={() => setTemplateId(null)}>← Other KPI</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          {template && <button className="btn primary" form="kpi-form" disabled={busy}>{busy ? 'Saving…' : existing ? 'Save changes' : 'Add KPI'}</button>}
        </>
      }
    >
      {!template ? (
        <>
          {sources.length > 1 && (
            <Field label="Data source">
              <select className="input" value={apiId} onChange={(e) => setApiId(e.target.value)}>
                {sources.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
          )}
          <div className="kpi-templates">
            {templatesFor(source.type).map((t) => {
              const used = (project.kpis || []).some((k) => k.template === t.id && k.apiId === apiId);
              return (
                <button key={t.id} className="kpi-template" onClick={() => pick(t)}>
                  <strong>{t.name}</strong>
                  <span className="muted small">{t.description}</span>
                  {used && <span className="pill neutral">already added</span>}
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <form id="kpi-form" className="form-grid" onSubmit={save}>
          <Field label="Name" full>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
          </Field>
          {template.options.map((o) => (
            <Field key={o.key} label={o.label} hint={o.help} full={o.type === 'chips' || o.type === 'toggle' || (o.type === 'select' && o.options.some((x) => x.label.length > 40))}>
              {o.type === 'select' && (
                <select className="input" value={String(options[o.key] ?? o.default)} onChange={(e) => setOpt(o.key, o.options.find((x) => String(x.value) === e.target.value)?.value ?? e.target.value)}>
                  {o.options.map((x) => <option key={x.value} value={String(x.value)}>{x.label}</option>)}
                </select>
              )}
              {o.type === 'date' && (
                <input className="input" type="date" value={options[o.key] ?? ''} onChange={(e) => setOpt(o.key, e.target.value)} />
              )}
              {o.type === 'number' && (
                <input className="input" type="number" min={o.min} max={o.max} value={options[o.key] ?? ''} onChange={(e) => setOpt(o.key, e.target.value === '' ? '' : Number(e.target.value))} placeholder="—" />
              )}
              {o.type === 'chips' && (
                <div className="option-chips">
                  {o.options.map((x) => {
                    const on = (options[o.key] || []).includes(x.value);
                    return <button type="button" key={x.value} className={`option-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggleChip(o.key, x.value)}>{on ? '✓ ' : ''}{x.label}</button>;
                  })}
                </div>
              )}
              {o.type === 'toggle' && (
                <label className="check-row">
                  <input type="checkbox" checked={!!options[o.key]} onChange={(e) => setOpt(o.key, e.target.checked)} />
                  <span>{options[o.key] ? 'Yes' : 'No'}</span>
                </label>
              )}
            </Field>
          ))}
          <Field label="Diagram" full>
            <div className="option-chips">
              {template.charts.map((c) => (
                <button type="button" key={c.id} className={`option-chip ${chart === c.id ? 'on' : ''}`} aria-pressed={chart === c.id} onClick={() => setChart(c.id)}>
                  {chart === c.id ? '✓ ' : ''}{c.label}
                </button>
              ))}
            </div>
          </Field>
          <p className="small muted full">Source: {source.name}. The values are calculated on GitHub Actions from the live data — saving starts a refresh.</p>
          {err && <p className="error-text full">{err}</p>}
        </form>
      )}
    </Modal>
  );
}
