import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase';

const generateLogo = httpsCallable<void, { image: string }>(functions, 'generateLogo');

export async function generatePlumbingLogo() {
  const result = await generateLogo();
  return result.data.image || null;
}
