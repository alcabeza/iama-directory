import type { AppSyncResolverEvent } from 'aws-lambda';
import {
  adminAction, adminList, deleteMyListing, setOpenToWork, getMyListing, peerDirectory, publicDirectory, recheckMyBadge, register, saveMyListing, type Who,
} from '../shared/listing';

export const handler = async (event: AppSyncResolverEvent<Record<string, any>> & { fieldName?: string }) => {
  const a = event.arguments ?? {};
  const field = event.fieldName ?? event.info?.fieldName;
  const who = (event.identity ?? {}) as Who;
  switch (field) {
    case 'publicDirectory': return publicDirectory();
    case 'peerDirectory': return peerDirectory();
    case 'register': return register(a.input);
    case 'getMyListing': return getMyListing(who);
    case 'saveMyListing': return saveMyListing(who, a.input);
    case 'recheckMyBadge': return recheckMyBadge(who);
    case 'deleteMyListing': return deleteMyListing(who);
    case 'setOpenToWork': return setOpenToWork(who, a.open === true);
    case 'adminList': return adminList();
    case 'adminAction': return adminAction(a.id, a.action);
    default: throw new Error(`Champ inconnu : ${field}`);
  }
};
