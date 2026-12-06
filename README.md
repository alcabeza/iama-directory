# iama Directory

Independent community directory of AWS Authorized Instructors (AAI), at `https://directory.iama.fr`.

- Each AAI signs up, pastes the address of their Credly AAI badge, and chooses who sees their listing: **AAI peers** (default) or **public**, field by field.
- Same look and options as the other iama.fr tools: IAMA graphic charter, light/dark mode, FR/EN, shared sign-in module.
- Accounts live in the Cognito user pool shared with evaluation.iama.fr and veille.iama.fr. Members with a verified badge join the `aai` group; the administrator is in `directory-admin`.

## How it works

- **Sign-up** (`register`, API key): the badge is checked (Credly public badge JSON, then the Open Badges v2 assertion), then the account is created in the shared pool (temporary password sent by Cognito, two-factor authentication at first sign-in). Existing iama.fr accounts sign in and create their listing from "My listing".
- **Badge check** (`amplify/functions/shared/credly.ts`): AWS Authorized Instructor badge, not revoked, not expired, belonging to the member (hashed email on the assertion, or same name). Anything unclear goes to the admin queue.
- **Monthly re-check** (`amplify/functions/recheck`, 1st of the month): a badge that expired or was revoked hides the listing and removes the `aai` group; a reminder is emailed 30 days before expiry.
- **Field filtering is server-side**: the browser never receives a field the reader is not allowed to see. Badge address and email are never returned to other members.

## Data

DynamoDB in eu-west-3 (`Listing` table, no direct browser access: everything goes through the `directory-api` Lambda).

## Deployment

Amplify app `iama-directory` (`d1jzo0lakllba9`, eu-west-3), branch `main`, not connected to GitHub:

1. Backend: `npx ampx pipeline-deploy --branch main --app-id d1jzo0lakllba9` (writes `amplify_outputs.json`).
2. Front end: `npm run build`, zip `dist/`, then `aws amplify create-deployment` / `start-deployment`.

Custom domain `directory.iama.fr`: CNAME on the WordPress.com DNS of iama.fr.

The `iama-directory` Cognito app client and the sign-in gate (accounts in `directory-only` can sign in only through that client) are defined in the pool owner's stack, `alcabeza/preassessment-aws`.
