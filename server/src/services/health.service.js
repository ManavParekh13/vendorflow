import { isDbUp } from '../config/db.js';

export async function getHealth({ registrationEnabled }) {
  const dbUp = await isDbUp();
  return { status: dbUp ? 'ok' : 'degraded', db: dbUp ? 'up' : 'down', registrationEnabled };
}

export const isReady = isDbUp;
