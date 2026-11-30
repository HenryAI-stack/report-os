import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

const saved = localStorage.getItem('report-os:theme');
if (saved) document.documentElement.dataset.theme = saved;

createRoot(document.getElementById('root')).render(<App />);
