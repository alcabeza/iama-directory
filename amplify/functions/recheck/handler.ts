import { recheckAll } from '../shared/listing';

export const handler = async () => {
  const r = await recheckAll();
  console.log('recheck', JSON.stringify(r));
  return r;
};
