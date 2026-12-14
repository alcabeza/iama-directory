import type { AppSyncResolverEvent } from 'aws-lambda';
import {
  adminAction, adminList, founderStats, publicCardBySlug, deleteMyListing, setAvailability, listingBySlug, readerLevel, getMyListing, peerDirectory, publicDirectory, recheckMyBadge, register, saveMyListing, type Who,
} from '../shared/listing';
import { library, libraryLink } from '../shared/library';
import { adminCopies } from '../shared/copies';
import { createSession, inviteInfo, mySessions, redeemInvite, redeemInviteJoin, revokeSession } from '../shared/invites';
import { adminReaderAction, adminReaders, deleteMyReader, getMyReader, readerJoin, readerRegister, saveMyReader } from '../shared/readers';
import { adminVoiceAction, adminVoiceList, voiceCreate, voiceDelete, voiceFeed, voicePost, voiceReact, voiceReport } from '../shared/voice';

export const handler = async (event: AppSyncResolverEvent<Record<string, any>> & { fieldName?: string }) => {
  const a = event.arguments ?? {};
  const field = event.fieldName ?? event.info?.fieldName;
  const who = (event.identity ?? {}) as Who;
  switch (field) {
    case 'publicDirectory': return publicDirectory();
    case 'founderStats': return founderStats();
    case 'publicVoiceFeed': return voiceFeed(null);
    case 'voiceFeed': return voiceFeed(who);
    case 'publicVoicePost': return voicePost(String(a.id), null);
    case 'voicePost': return voicePost(String(a.id), who);
    case 'voiceCreate': return voiceCreate(who, typeof a.input === 'string' ? JSON.parse(a.input) : a.input ?? {});
    case 'voiceDelete': return voiceDelete(who, String(a.id));
    case 'voiceReact': return voiceReact(who, String(a.id), String(a.kind));
    case 'voiceReport': return voiceReport(who?.sub ? who : null, String(a.id), a.reason, a.contact);
    case 'adminVoiceList': return adminVoiceList();
    case 'adminVoiceAction': return adminVoiceAction(String(a.id), String(a.action));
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
    case 'library': return library(who);
    case 'libraryLink': return libraryLink(who, String(a.item), String(a.lang));
    case 'readerRegister': return readerRegister(a.input);
    case 'readerJoin': return readerJoin(who, a.input);
    case 'getMyReader': return getMyReader(who);
    case 'saveMyReader': return saveMyReader(who, a.input);
    case 'deleteMyReader': return deleteMyReader(who);
    case 'adminReaders': return adminReaders();
    case 'adminCopies': return adminCopies();
    case 'mySessions': return mySessions(who);
    case 'createSession': return createSession(who, a.input);
    case 'revokeSession': return revokeSession(who, String(a.id));
    case 'inviteInfo': return inviteInfo(String(a.token));
    case 'redeemInvite': return redeemInvite(a.input);
    case 'redeemInviteJoin': return redeemInviteJoin(who, a.input);
    case 'adminReaderAction': return adminReaderAction(String(a.id), String(a.action));
    case 'adminList': return adminList();
    case 'adminAction': return adminAction(a.id, a.action);
    default: throw new Error(`Champ inconnu : ${field}`);
  }
};
