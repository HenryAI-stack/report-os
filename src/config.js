// Firebase web config is NOT secret — it only identifies the Firebase project.
// Fill in from: Firebase console → Project settings → Your apps → Web app → SDK setup.
// Values can also be supplied at build time via VITE_FIREBASE_* variables (see README).
export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'REPLACE_ME',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'REPLACE_ME.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'REPLACE_ME',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || 'REPLACE_ME',
};

// Only these Google accounts may enter the app.
export const ALLOWED_EMAILS = ['maximilianb@gmail.com'];

// Private repository that holds all report-os data.
export const DATA_REPO = { owner: 'HenryAI-stack', repo: 'report-os-data', branch: 'main' };

// Dev-only shortcut: `npm run dev` with VITE_DEV_BYPASS=1 skips Google login locally.
export const DEV_BYPASS = import.meta.env.DEV && import.meta.env.VITE_DEV_BYPASS === '1';

export const isFirebaseConfigured = !String(firebaseConfig.apiKey).startsWith('REPLACE');
