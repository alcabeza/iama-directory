import { makeCopy } from '../shared/copies';

export const handler = async (event: { code?: string }) => {
  if (!event?.code) return { ok: false };
  return makeCopy(String(event.code));
};
