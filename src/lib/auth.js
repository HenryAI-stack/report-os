import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
} from 'firebase/auth';
import { firebaseConfig, ALLOWED_EMAILS, DEV_BYPASS, isFirebaseConfigured } from '../config.js';

let auth = null;
if (isFirebaseConfigured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
}

export const isAllowed = (email) =>
  !!email && ALLOWED_EMAILS.map((e) => e.toLowerCase()).includes(email.toLowerCase());

/** Subscribe to auth changes. Callback receives { user, error }. */
export function watchAuth(cb) {
  if (DEV_BYPASS) {
    cb({ user: { email: ALLOWED_EMAILS[0], displayName: 'Dev mode', photoURL: '' } });
    return () => {};
  }
  if (!auth) {
    cb({ user: null, error: 'Firebase is not configured yet — fill in src/config.js.' });
    return () => {};
  }
  return onAuthStateChanged(auth, async (user) => {
    if (user && !isAllowed(user.email)) {
      await fbSignOut(auth);
      cb({ user: null, error: `${user.email} is not authorised for report-os.` });
      return;
    }
    cb({ user });
  });
}

export async function signIn() {
  if (!auth) throw new Error('Firebase is not configured yet.');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account', login_hint: ALLOWED_EMAILS[0] });
  await signInWithPopup(auth, provider);
}

export async function signOut() {
  if (auth) await fbSignOut(auth);
}
