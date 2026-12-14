import { recheckAll } from '../shared/listing';
import { recheckReaders } from '../shared/readers';

export const handler = async () => {
  const r = await recheckAll();
  console.log('recheck', JSON.stringify(r));
  const readers = await recheckReaders();
  console.log('recheck readers', JSON.stringify(readers));
  return { ...r, readers };
};
