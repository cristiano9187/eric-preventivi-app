const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

initializeApp();

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

const DATABASE_ID = 'ai-studio-6693610d-2ec3-486d-82e1-c607e64f8c71';
const db = getFirestore(DATABASE_ID);

const ALLOWED_ORIGINS = [
  'https://eric-preventivi.web.app',
  'https://eric-preventivi.firebaseapp.com',
];
const LOCALHOST_ORIGIN = /^http:\/\/localhost:\d+$/;
const ADMIN_EMAILS = ['christian.yamepi@gmail.com', 'eric.bopda99@gmail.com'];

const MODEL = 'gemini-2.5-flash-image';
const LOGO_PROMPT =
  'A professional and modern logo for a plumbing business named "azienda termoidraulica di eric". ' +
  'The logo should feature a stylized wrench and a water drop in a minimalist, clean design. ' +
  'Colors: Professional deep blue and silver. White background. High resolution, vector style.';

const MAX_BODY_BYTES = 1024;
const MAX_PER_USER_PER_DAY = 5;
const MAX_TOTAL_PER_DAY = 20;

function isAllowedOrigin(origin) {
  return ALLOWED_ORIGINS.includes(origin) || LOCALHOST_ORIGIN.test(origin);
}

async function isAllowedUser(token) {
  if (!token.email || token.email_verified !== true) return false;
  if (ADMIN_EMAILS.includes(token.email)) return true;
  const snap = await db.collection('users').doc(token.email).get();
  return snap.exists;
}

// Counters live in a collection that Firestore rules do not expose to clients.
async function consumeDailyQuota(uid) {
  const day = new Date().toISOString().slice(0, 10);
  const ref = db.collection('_quota').doc(`logo-${day}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() : {};
    const total = data.total || 0;
    const perUser = (data.users && data.users[uid]) || 0;
    if (total >= MAX_TOTAL_PER_DAY || perUser >= MAX_PER_USER_PER_DAY) {
      throw new HttpsError('resource-exhausted', 'Daily logo generation limit reached.');
    }
    tx.set(
      ref,
      { total: FieldValue.increment(1), users: { [uid]: FieldValue.increment(1) } },
      { merge: true },
    );
  });
}

exports.generateLogo = onCall(
  {
    region: 'europe-west2',
    cors: [...ALLOWED_ORIGINS, LOCALHOST_ORIGIN],
    secrets: [GEMINI_API_KEY],
    maxInstances: 2,
    concurrency: 4,
    timeoutSeconds: 60,
    memory: '256MiB',
  },
  async (request) => {
    const origin = request.rawRequest.headers.origin || '';
    if (!isAllowedOrigin(origin)) {
      throw new HttpsError('permission-denied', 'Origin not allowed.');
    }
    const bodySize = Number(request.rawRequest.headers['content-length'] || 0);
    if (bodySize > MAX_BODY_BYTES || (request.data && Object.keys(request.data).length > 0)) {
      throw new HttpsError('invalid-argument', 'This operation takes no input.');
    }
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Sign-in required.');
    }
    if (!(await isAllowedUser(request.auth.token))) {
      throw new HttpsError('permission-denied', 'User not allowed.');
    }

    await consumeDailyQuota(request.auth.uid);

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-goog-api-key': GEMINI_API_KEY.value(),
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: LOGO_PROMPT }] }],
          generationConfig: {
            candidateCount: 1,
            responseModalities: ['IMAGE'],
            imageConfig: { aspectRatio: '1:1' },
          },
        }),
      },
    );

    if (!res.ok) {
      console.error('Gemini error', res.status, (await res.text()).slice(0, 500));
      throw new HttpsError('unavailable', 'Logo generation failed.');
    }

    const json = await res.json();
    const parts = json.candidates?.[0]?.content?.parts || [];
    const imagePart = parts.find((p) => p.inlineData && p.inlineData.data);
    if (!imagePart) {
      throw new HttpsError('internal', 'No image returned.');
    }
    const mimeType = imagePart.inlineData.mimeType || 'image/png';
    return { image: `data:${mimeType};base64,${imagePart.inlineData.data}` };
  },
);
