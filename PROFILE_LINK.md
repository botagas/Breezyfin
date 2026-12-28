# Home profile linking

Use [v3](#batch-link-and-permission-confirmation-v3) for batch linking with
optional playback permission. [Version 2](#batch-profile-link-v2) links
multiple profiles without changing permissions. Version 1 links only the
active account. [Playback v2](HOME_LAUNCH.md) has a separate version number.

## Home profile link v1

The proof of concept links one active Breezyfin account to Home. The user must
start in Home on a trusted Jellyfin server. Use HTTPS where available. Apps
must treat launch parameters as untrusted. A server ID identifies a library
but cannot authenticate the caller. Only approve a matching code you just
requested on this TV. Approval grants a separate Jellyfin sign-in.

## Messages

Both apps use Application Manager launch params under `breezyfinProfileLink`.
Home checks `breezyfinProfileLinkVersion: 1` on `com.breezyfin.app` through
installedApps. The playback capability is independent. Use these exact fields.

| Direction | action | Additional fields |
| --- | --- | --- |
| Home to Breezyfin | `authorizeProfile` | `code`, `expiresAt` |
| Breezyfin to Home | `profileAuthorized` | `userId` |
| Breezyfin to Home | `cancelProfileLink` | None |

All three messages carry numeric `version: 1`, `action`, `requestId` and
`serverId`. Home generates a random 128-bit request ID for each attempt.
Request, server and user IDs use 32 lowercase hexadecimal characters.
The code is a six-digit string. Expiry is Unix time in milliseconds, at
most four minutes from initiation. Replies must echo the request and server
IDs. The return destination is always `tld.my.minimalhome`.

## Authorization and recovery

1. Home checks the server identity and Quick Connect availability. Home
   initiates Quick Connect and keeps the secret in memory. The user reads
   the code and chooses **Open Breezyfin**.
2. Breezyfin accepts a cold or warm request through its existing launch
   inbox. It waits for session restore. It checks the public server ID and
   the authenticated user at `/Users/Me`. Stop playback and select the
   desired account before linking. Crash recovery takes priority.
3. The user must compare the code, server and account and select **Approve
   link**. Cancel is focused first. Breezyfin submits
   `POST /QuickConnect/Authorize?code=…` on its own authenticated server.
   Only a true result permits a success reply. A session change, hiding
   before completion or a newer request invalidates pending work.
4. Home accepts the first matching reply while waiting. It waits for the
   foreground, rechecks server identity and uses its own secret to check
   Quick Connect and authenticate with a new Home device ID. It must match
   the returned user ID before presenting **Link profile**. Confirmation
   adds or renews the profile at that server address and activates it.
   Anyone with the remote can then select the profile.
5. On rejection, timeout, lost callback or process eviction, cancel and retry
   from Home. Manual Quick Connect remains available. No pending link survives
   a Home restart. Cancellation cannot undo an authorization that the server
   already processed. Discarding an issued session locally may leave an entry
   in Jellyfin's device list. Revoke that session in Jellyfin if necessary.

Never include tokens, passwords, Quick Connect secrets, server URLs, device IDs,
profile lists or callback addresses in launch messages. Do not log codes or
payloads. The launcher helper reads capability metadata only. Linking does
not change playback settings, synchronize future account changes or sign
either app out when the other removes a profile.

## Batch profile link v2

The manifest keeps the singular v1 field and adds
`breezyfinProfileLinkVersions: [1, 2]`. The helper exposes the array only for
Breezyfin. Home uses v2 when the array includes 2 and v3 is unavailable. A v1-only peer
continues to use the original flow. The same envelope, app IDs, normalized
IDs and four-minute window apply to v2.

- Home sends `version: 2`, `action: "authorizeProfiles"`, `requestId`,
  `serverId`, `expiresAt` and `slots`. Each slot has a sequential string
  `slotId` starting at `"1"` and a distinct six-digit `code`. Home prepares
  three slots. Breezyfin accepts one to three slots.
- Breezyfin checks the active server and validates each saved session for
  that address with its own authenticated user lookup. Validation must
  never activate another account. The user must check the numbered codes
  and approve the selected profiles. Each profile uses one code.
- Breezyfin replies with `version: 2`, `action: "profilesAuthorized"`,
  the request and server IDs, and `results` in selection order. Each result
  has a unique known `slotId`. Status `authorized` includes the verified
  `userId` and an `active` boolean. Status `authorizationFailed` includes
  no account identity. An unused slot has no result. Cancellation uses
  `cancelProfileLink` with version 2.
- For both versions, Home generates an independent device ID before each
  initiation. Home uses that same ID through polling, exchange and later
  authenticated requests. Only Home holds the secrets. Unused requests
  expire on the server.
- Home checks each returned user against the authenticated session. Save
  writes verified profiles together. Existing entries retain names and
  positions. Matching uses the user and verified server IDs, with a URL
  fallback for older entries. An empty Home prefers the included active
  account. Otherwise Home preserves its selection. A renewal replaces the
  previous local sign-in. Home attempts to log out discarded new sessions.
  Interrupted authorizations or failed cleanup can leave sessions in Jellyfin.

## Batch link and permission confirmation v3

The helper exposes `breezyfinProfileLinkVersions: [1, 2, 3]`. Home publishes
its public key and displays its fingerprint with the numbered codes. If the
helper cannot publish the key, Home uses v2 without permission changes.

1. Version 3 uses the v2 request and response fields. Each authorized result
   adds `switching` with `automatic`, `ask` or `pending`. These labels convey
   status only. The checkbox starts clear. The user must approve the selected
   accounts and compare the pairing code when enabling a new pairing.
   A different pinned key blocks new permissions. Linking remains available.
2. Breezyfin keeps explicit consent in memory for successfully approved
   pending slots until the original deadline. Returning to Home suspends
   the client. A restart loses consent. Existing grants remain unchanged
   when the checkbox is clear or Home cancels.
3. Home verifies Quick Connect sessions and saves the profiles before sending
   a receipt. Only saved pending slots participate. Home launches Breezyfin
   with `breezyfinProfileLink`, version 3, action `profilesSaved`, fresh
   `requestId`, original `linkId` (the first request ID), `serverId`,
   `expiresAt`, `slots` (unique slot ID strings) and `signature`.
   Use the [paired Home signing key](HOME_LAUNCH.md#paired-home-switching)
   and the UTF-8 JSON array
   `[3,"profilesSaved",requestId,linkId,serverId,expiresAt,[[slotId,userId],...]]`.
   Breezyfin reconstructs the normalized user IDs from the approved slots.
4. Breezyfin checks the signature, runtime session, server, revocations and
   each saved sign-in. It can grant a validated inactive session without
   switching users. It returns `switchingResults` with version 3, the receipt
   request ID, server ID and successful slot IDs in `slots`. Home treats an
   absent reply as unconfirmed. Profiles remain saved even on failure.
   Check actual permissions in Breezyfin → Settings → Integrations.
