# Home profile link v1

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
