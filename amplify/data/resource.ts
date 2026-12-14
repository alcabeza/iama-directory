import { a, defineData, type ClientSchema } from '@aws-amplify/backend';
import { api } from '../functions/api/resource';

// Groupes du pool Cognito partagé : « aai » = instructeurs dont le badge est vérifié ; « directory-admin » = administrateur
const AAI = 'aai';
const ADMIN = 'directory-admin';

const schema = a.schema({
  // Fiches de l'annuaire. Aucun accès direct depuis le navigateur : tout passe par la Lambda, qui filtre les champs selon le lecteur.
  Listing: a
    .model({
      owner: a.string(), // sub Cognito
      slug: a.string(), // adresse publique de la fiche : #/aai/<slug>
      editedAt: a.string(), // dernière modification par l'AAI (la vérification mensuelle n'y touche pas)
      unavailable: a.json(), // périodes d'indisponibilité
      availabilityRemindedAt: a.string(),
      specialties: a.json(),
      knowledgeCount: a.integer(),
      email: a.string(), // adresse de connexion, jamais affichée
      displayName: a.string().required(),
      country: a.string().required(),
      openToWork: a.boolean(), // ancien champ, remplacé par availability
      openToWorkAt: a.string(),
      availability: a.string(), // open | contact | closed
      contactEmail: a.string(),
      delivery: a.json(), // { vilt, viltEquip, ilt, iltAbroad, hybrid, offHours, weekends }
      phone: a.string(),
      signal: a.string(), // numéro ou nom d'utilisateur Signal
      whatsapp: a.string(), // numéro WhatsApp
      telegram: a.string(), // nom d'utilisateur Telegram
      booking: a.string(), // lien de prise de rendez-vous
      publicCard: a.json(), // { on, items } : carte de visite publique choisie par l'AAI
      sealed: a.string(), // coordonnées chiffrées (KMS + AES-256-GCM), jamais en clair
      openTo: a.string().array(), // coTeaching | substitute | studyBuddy | mentoring | experience
      title: a.string(),
      affiliation: a.string(), // premier statut, gardé pour compatibilité
      affiliations: a.string().array(), // independent | atp | aws | awsAgency, cumulables
      atpPartners: a.string().array(),
      awsAgency: a.string(), // agence par laquelle l'AAI travaille pour AWS
      bio: a.string(),
      region: a.string(),
      languages: a.string().array(),
      domains: a.string().array(),
      courses: a.string().array(),
      approvedCourses: a.string().array(), // cours habilités, lus dans le rapport AAI Report
      approvedAt: a.string(),
      certifications: a.string().array(),
      linkedin: a.string(),
      website: a.string(),
      photo: a.string(),
      badgeUrl: a.string().required(), // privée : sert uniquement à la vérification
      badgeId: a.string(),
      badgeName: a.string(),
      badgeExpires: a.string(),
      status: a.string(), // verified | review | failed | expired
      statusNote: a.string(),
      verifiedAt: a.string(),
      founderNo: a.integer(), // membre fondateur n° 1 à 100, jamais retiré
      checkedAt: a.string(),
      mode: a.string(), // peers | public
      noindex: a.boolean(),
      visibility: a.json(), // { champ: 'public' | 'peers' | 'hidden' }
      hidden: a.boolean(), // masquée par l'administrateur
      uiLang: a.string(),
    })
    .authorization((allow) => [allow.groups([ADMIN])]),

  // Voice of AAI : posts d'AAI vérifiés. Aucun accès direct : tout passe par la Lambda, qui filtre selon le lecteur.
  Post: a
    .model({
      title: a.string(), body: a.string(), lang: a.string(), titleEn: a.string(), bodyEn: a.string(), titlePt: a.string(), bodyPt: a.string(), titleEs: a.string(), bodyEs: a.string(), titleIt: a.string(), bodyIt: a.string(), titleFr: a.string(), bodyFr: a.string(), // texte d'origine, versions anglaise, portugaise, espagnole et italienne automatiques
      tags: a.string().array(), audience: a.string(), // public | aai
      anonymous: a.boolean(),
      authorTag: a.string(), // empreinte HMAC de l'auteur (non réversible)
      authorSealed: a.string(), // identité de l'auteur, chiffrée (KMS)
      authorListingId: a.string(), authorName: a.string(), // seulement pour un post signé
      status: a.string(), hiddenReason: a.string(), // published | hidden | removed
      reactors: a.json(), reports: a.json(), editedAt: a.string(),
    })
    .authorization((allow) => [allow.groups([ADMIN])]),
  publicVoiceFeed: a.query().returns(a.json()).authorization((allow) => [allow.publicApiKey()]).handler(a.handler.function(api)),
  voiceFeed: a.query().returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  publicVoicePost: a.query().arguments({ id: a.string().required() }).returns(a.json()).authorization((allow) => [allow.publicApiKey()]).handler(a.handler.function(api)),
  voicePost: a.query().arguments({ id: a.string().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  voiceCreate: a.mutation().arguments({ input: a.json().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  voiceDelete: a.mutation().arguments({ id: a.string().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  voiceReact: a.mutation().arguments({ id: a.string().required(), kind: a.string().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  voiceReport: a.mutation().arguments({ id: a.string().required(), reason: a.string().required(), contact: a.string() }).returns(a.json()).authorization((allow) => [allow.publicApiKey(), allow.authenticated()]).handler(a.handler.function(api)),
  adminVoiceList: a.query().returns(a.json()).authorization((allow) => [allow.groups([ADMIN])]).handler(a.handler.function(api)),
  adminVoiceAction: a.mutation().arguments({ id: a.string().required(), action: a.string().required() }).returns(a.json()).authorization((allow) => [allow.groups([ADMIN])]).handler(a.handler.function(api)),

  // Référentiel des lecteurs certifiés AWS (livres d'IAMA) : séparé des fiches de l'annuaire, jamais affiché.
  // Aucun accès direct : tout passe par la Lambda.
  Reader: a
    .model({
      owner: a.string(), username: a.string(), email: a.string(), displayName: a.string(),
      credlyUrl: a.string(), credlyKey: a.string(), holder: a.string(), certifications: a.string().array(), certExpires: a.string(),
      status: a.string(), statusNote: a.string(), verifiedAt: a.string(), checkedAt: a.string(), // verified | review | failed | expired
      newsConsent: a.boolean(), newsConsentAt: a.string(), termsAt: a.string(), // nouvelles d'IAMA : facultatif, non coché par défaut
      source: a.string(), invitedBy: a.string(), createdAccount: a.boolean(), uiLang: a.string(), // self | instructor
    })
    .authorization((allow) => [allow.groups([ADMIN])]),
  // Exemplaires nominatifs : registre des codes de traçabilité (IAMA-XXXX-XXXX → destinataire)
  Copy: a
    .model({
      owner: a.string(), name: a.string(), email: a.string(), item: a.string(), lang: a.string(),
      status: a.string(), masterKey: a.string(), masterEtag: a.string(), fileKey: a.string(), fileName: a.string(), // pending | ready | failed
      requestedAt: a.string(), readyAt: a.string(), downloads: a.integer(), lastDownloadAt: a.string(), error: a.string(),
    })
    .authorization((allow) => [allow.groups([ADMIN])]),
  // Espace instructeur : sessions d'invitation et liens à usage unique pour les stagiaires
  InviteSession: a
    .model({ owner: a.string(), instructorName: a.string(), label: a.string(), items: a.string().array(), lang: a.string(), expiresAt: a.string(), revoked: a.string() })
    .authorization((allow) => [allow.groups([ADMIN])]),
  Invite: a
    .model({ sessionId: a.string(), owner: a.string(), n: a.integer(), expiresAt: a.string(), usedAt: a.string(), usedBy: a.string() })
    .authorization((allow) => [allow.groups([ADMIN])]),
  mySessions: a.query().returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  createSession: a.mutation().arguments({ input: a.json().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  revokeSession: a.mutation().arguments({ id: a.string().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  inviteInfo: a.query().arguments({ token: a.string().required() }).returns(a.json()).authorization((allow) => [allow.publicApiKey(), allow.authenticated()]).handler(a.handler.function(api)),
  redeemInvite: a.mutation().arguments({ input: a.json().required() }).returns(a.json()).authorization((allow) => [allow.publicApiKey()]).handler(a.handler.function(api)),
  redeemInviteJoin: a.mutation().arguments({ input: a.json().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  adminCopies: a.query().returns(a.json()).authorization((allow) => [allow.groups([ADMIN])]).handler(a.handler.function(api)),
  readerRegister: a.mutation().arguments({ input: a.json().required() }).returns(a.json()).authorization((allow) => [allow.publicApiKey()]).handler(a.handler.function(api)),
  readerJoin: a.mutation().arguments({ input: a.json().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  getMyReader: a.query().returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  saveMyReader: a.mutation().arguments({ input: a.json().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  deleteMyReader: a.mutation().returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  adminReaders: a.query().returns(a.json()).authorization((allow) => [allow.groups([ADMIN])]).handler(a.handler.function(api)),
  adminReaderAction: a.mutation().arguments({ id: a.string().required(), action: a.string().required() }).returns(a.json()).authorization((allow) => [allow.groups([ADMIN])]).handler(a.handler.function(api)),

  // Annuaire public : fiches en mode public, champs ouverts au public
  publicDirectory: a.query().returns(a.json()).authorization((allow) => [allow.publicApiKey()]).handler(a.handler.function(api)),
  // Compteur des membres fondateurs (page d'accueil)
  founderStats: a.query().returns(a.json()).authorization((allow) => [allow.publicApiKey(), allow.authenticated()]).handler(a.handler.function(api)),
  // Annuaire des pairs : AAI vérifiés (groupe aai), administrateur, ou salariés Amazon (@amazon.com) — contrôlé dans la Lambda
  publicListing: a.query().arguments({ slug: a.string().required() }).returns(a.json()).authorization((allow) => [allow.publicApiKey()]).handler(a.handler.function(api)),
  // Carte de visite publique (vCard) : fiche publique, ouverte aux missions, carte activée par l'AAI
  publicCard: a.query().arguments({ slug: a.string().required() }).returns(a.json()).authorization((allow) => [allow.publicApiKey()]).handler(a.handler.function(api)),
  peerListing: a.query().arguments({ slug: a.string().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  peerDirectory: a.query().returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  // Inscription : vérification du badge puis création du compte dans le pool partagé
  register: a
    .mutation()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [allow.publicApiKey()])
    .handler(a.handler.function(api)),
  getMyListing: a.query().returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  saveMyListing: a
    .mutation()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(api)),
  recheckMyBadge: a
    .mutation()
    .arguments({ badgeUrl: a.string() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(api)),
  setAvailability: a
    .mutation()
    .arguments({ availability: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(api)),
  deleteMyListing: a.mutation().returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  // Bibliothèque des instructeurs : livres réservés aux AAI vérifiés (contrôle du groupe dans la Lambda)
  library: a.query().returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  libraryLink: a.query().arguments({ item: a.string().required(), lang: a.string().required() }).returns(a.json()).authorization((allow) => [allow.authenticated()]).handler(a.handler.function(api)),
  adminList: a.query().returns(a.json()).authorization((allow) => [allow.groups([ADMIN])]).handler(a.handler.function(api)),
  adminAction: a
    .mutation()
    .arguments({ id: a.string().required(), action: a.string().required() })
    .returns(a.json())
    .authorization((allow) => [allow.groups([ADMIN])])
    .handler(a.handler.function(api)),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
    apiKeyAuthorizationMode: { expiresInDays: 365 },
  },
});
