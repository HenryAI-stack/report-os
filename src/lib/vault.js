// Cross-device storage for the GitHub token: one Firestore document that only the
// allowed Google account can read or write (enforced by firestore.rules).
import { getApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc } from 'firebase/firestore/lite';

const ref = () => doc(getFirestore(getApp()), 'vault', 'github');

const explain = (e) => {
  if (e?.code === 'permission-denied') {
    return 'Firestore refused access — publish the security rules from firestore.rules (see README).';
  }
  if (e?.code === 'not-found' || /database .* does not exist/i.test(e?.message || '')) {
    return 'Firestore is not enabled yet — create a Firestore database in the Firebase console (see README).';
  }
  return e?.message || String(e);
};

export async function loadVaultToken() {
  try {
    const snap = await getDoc(ref());
    return snap.exists() ? snap.data().token || '' : '';
  } catch (e) {
    throw new Error(explain(e));
  }
}

export async function saveVaultToken(token, email) {
  try {
    await setDoc(ref(), { token, savedBy: email, savedAt: new Date().toISOString() });
  } catch (e) {
    throw new Error(explain(e));
  }
}
