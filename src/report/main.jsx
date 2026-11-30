// Chart renderer for report emails. The report job (report-os-data, headless Chrome) injects
// window.__REPORT__ = { charts: [{ id, chart }], logos: [connector types] } and photographs every [data-shot] element.
// Holds no data itself and needs no login.
import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { KpiChart } from '../components/Charts.jsx';
import { logoFor } from '../lib/logos.js';

function Report({ data }) {
  useEffect(() => { const t = setTimeout(() => { window.__REPORT_READY__ = true; }, 150); return () => clearTimeout(t); }, []);
  return (
    <div className="report-page">
      {(data.logos || []).map((t) => logoFor(t) && (
        <div key={t} className="report-logo" data-shot={`logo-${t}`}><img src={logoFor(t)} alt="" /></div>
      ))}
      {(data.charts || []).map((c) => (
        <section key={c.id} className="report-chart" data-shot={c.id}><KpiChart chart={c.chart} /></section>
      ))}
    </div>
  );
}

document.documentElement.dataset.theme = 'light';
createRoot(document.getElementById('root')).render(<Report data={window.__REPORT__ || { charts: [], logos: [] }} />);
