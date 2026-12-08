import type { AppSyncResolverEvent } from 'aws-lambda';
import {
  adminAction, adminList, publicCardBySlug, deleteMyListing, setAvailability, listingBySlug, readerLevel, getMyListing, peerDirectory, publicDirectory, recheckMyBadge, register, saveMyListing, type Who,
} from '../shared/listing';

export const handler = async (event: AppSyncResolverEvent<Record<string, any>> & { fieldName?: string }) => {
  const a = event.arguments ?? {};
  const field = event.fieldName ?? event.info?.fieldName;
  const who = (event.identity ?? {}) as Who;
  switch (field) {
    case 'publicDirectory': return publicDirectory();
    case 'peerDirectory': return peerDirectory(who);
    case 'publicCard': return publicCardBySlug(String(a.slug));
    case 'publicListing': return listingBySlug(String(a.slug), 'public');
    case 'peerListing': return listingBySlug(String(a.slug), readerLevel(who), who);
    case 'register': return register(a.input);
    case 'getMyListing': return getMyListing(who);
    case 'saveMyListing': return saveMyListing(who, a.input);
    case 'recheckMyBadge': return recheckMyBadge(who);
    case 'deleteMyListing': return deleteMyListing(who);
    case 'setAvailability': return setAvailability(who, String(a.availability));
    case 'adminList': return adminList();
    case 'adminAction': return adminAction(a.id, a.action);
    default: throw new Error(`Champ inconnu : ${field}`);
  }
};
