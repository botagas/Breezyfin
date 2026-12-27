# Home playback launch contract v2

> [!NOTE]
> Breezyfin Home is a separate companion app that is not yet publicly available.
> The built-in Home view in Breezyfin does not require the companion app.

Breezyfin Home can launch `com.breezyfin.app` through Application Manager.
Breezyfin advertises `breezyfinLaunchVersion: 2` in its application manifest.
Home must also require `breezyfinPlaybackIntentVersion: 1`. Install or roll back the client, Home and root helper together.

The launch parameters contain a `breezyfinHome` object:

| Field | Required value |
| --- | --- |
| `version` | Numeric `2` |
| `profilePolicy` | `ask` or `match-home` |
| `action` | `play` |
| `requestId` | 16 cryptographically random bytes encoded as 32 lowercase hexadecimal characters |
| `itemId` | Jellyfin Movie or Episode GUID |
| `serverId` | Jellyfin server GUID from `/System/Info/Public`; not a local saved-server key |
| `serverUrl` | HTTP(S) server base URL, at most 2048 characters, without credentials, whitespace, backslashes, query or fragment |
| `userId` | Jellyfin user GUID for the displayed Home card |

Home and Breezyfin ship as a matched private trial pair. Reject other playback versions.
Only the eight fields above are valid in the playback object. Ignore platform metadata
outside the object. Reject simultaneous playback and profile-link requests. Accept GUIDs
as 32 hexadecimal characters or canonical UUID strings. Compare normalized IDs.
The independent Quick Connect contract retains its own version numbers.

`ask` permits playback for the same verified account. On mismatch, require explicit local
confirmation or sign-in. Home can request `match-home` only when installed metadata
advertises the policy in `breezyfinPlaybackPolicies`. Reject unknown policies.
The client must ask on mismatch unless every pairing and permission check succeeds.

The launcher must not send access tokens, playback URLs, track selections or cached positions.
Breezyfin uses its own authenticated session. It verifies the server ID through that session's
server endpoint and verifies the active user ID before fetching the item.
The address in the request is an account-selection hint; the request does not authorize an
automatic connection, account switch or credential transfer.

The early inbox captures initial platform parameters before React mounts and accepts
`webOSLaunch` and `webOSRelaunch` events. It keeps only the latest request and remembers
the most recent 128 request IDs in memory and session storage. Only opaque request IDs
are stored; request bodies, account IDs and credentials are not stored in the receipt ledger.
The listener writes the receipts again before page unload because Settings clears session
storage before reloading. Retained platform parameters cannot replay an accepted request
after an ordinary reload or a Settings cache wipe. Storage failures retain in-memory
deduplication without preventing new launches. Ordinary launches do not start playback.
Pending requests do not survive a page reload, application restart or crash recovery.
Crash recovery takes precedence only during its active startup attempt. Missing, invalid
or expired saved sessions must release that attempt and discard the stale crash action.
An explicit login also discards stale recovery before opening the user's Home panel, so
later Home playback requests can proceed without restoring another account's snapshot.

## Confirmed account switching

Breezyfin verifies the server ID through its current connection. For a different
user, Breezyfin looks for one saved account on the same local server entry.
It validates that user's saved sign-in with `/Users/Me` before showing **Switch account**.
The profile names and images come from Breezyfin's saved server and verified user.
The request supplies no display names, images or credentials.

**Switch account** checks server and session identity again. Only the exact saved
session can replace the active account. The transition resets panel state and
history and resumes the pending request under the new session generation. If
activation fails, Breezyfin attempts to restore the previous saved session.
An item failure after successful activation leaves the confirmed account active.
Back or Cancel before activation abandons the request and preserves the active user.

The user must stop active playback and leave any SyncPlay group or JellyWatchParty
room before switching. A connection failure offers Retry. Missing or expired accounts
and other servers use the login flow after the notice closes. A matching login
continues the pending request. The optional consent checkbox can save a grant only after activation.

Breezyfin fetches fresh item metadata and progress. It stages the item's Details view and
then calls the existing playback entry point without explicit track overrides.
Player owns audio/subtitle preferences, source negotiation, resume, quality and required
consent. SyncPlay retains its existing queue and participation decisions.
An already-playing matching item only reveals the player controls.

Cancellation, a newer request, session replacement, hiding during preparation and unmount
invalidate asynchronous preparation. After the existing playback coordinator accepts the
request, normal Player and SyncPlay lifecycle behavior owns playback.
An initial request received while already hidden waits for foreground before preparation.
A completion that observes hidden state cancels only its own pending request and loading
notice, even if the visibility event has not arrived. It cannot clear a newer request.
Leaving Player retains layered Back handling and returns to the item Details page, then
Breezyfin Home. The TV Home button remains a platform action.

Missing server identity and unavailable items produce specific app-authored notices.
Unexpected lookup failures produce a generic notice without raw exception text.
Cancelled or superseded requests must not publish a late failure notice.

Errors do not launch another client or account. The Home launcher owns its separate
Jellyfin Native option and must preserve that client's existing launch behavior.

## Caller verification investigation

LG documents [Application Manager parameters](https://webostv.developer.lge.com/develop/references/application-manager)
and [launch events](https://webostv.developer.lge.com/develop/guides/app-lifecycle-management).
Neither contract guarantees an authenticated caller to the receiving web app. Never
authorize from launch parameters, event flags, a foreground transition, an app title,
a matching account or the duplicate receipt cache. The server URL is display-only.

LG distinguishes [service message senders](https://webostv.developer.lge.com/develop/references/webos-service-reference)
from message payloads. On the trial C2, the installed webos-service library strips a PID
from applicationID and falls back to senderServiceName when applicationID is empty.
Both running apps reached the existing helper status method. A retained playback launch
had no recognized caller field. These observations do not establish caller authenticity.
The trial status check distinguished Home, Breezyfin and the shell. These observations
cannot establish OS enforcement. Missing or inconsistent identity fails closed.

### Stage 2B playback intent verification

1. Home normalizes all three GUIDs to lowercase hex without hyphens. Home serializes
   the server URL with the URL API and removes trailing slashes.
2. Home calls `registerPlaybackIntent` on `tld.my.minimalhome.service` with the eight
   fields directly. The root helper requires the LS2 application ID and sender to
   agree on `tld.my.minimalhome`. Only the newest valid registration remains in memory.
   Home must receive a successful registration with the same request ID before launch.
3. Home sends the same object under `breezyfinHome`. After session restoration in
   the foreground, Breezyfin sends the parsed object directly to `consumePlaybackIntent`
   before account resolution, sign-in prompts or playback. The helper requires
   `com.breezyfin.app` on both identity checks. It compares all eight fields and
   clears the match before replying. An intent expires after 30 seconds or helper restart.
4. Both calls require a positive response within four seconds with the matching ID.
   Denial, expiry, replay or missing verification stops the request. Start again from
   Home. The same parsed request can continue through confirmation or login without
   consuming twice. Never log the body or persist the intent.

This check binds playback to a recent registration. It cannot prove who sent a launch
event or protect against a modified package, debugger or compromised helper.

## Paired Home switching

The private trial uses a user-confirmed signing key independently of webOS
caller attribution. OS enforcement remains unverified. Only pair a trusted
installation. Do not rely on foreground state, app labels or the public key
returned by the helper without comparing the codes on both screens.

1. Home stores an ECDSA P-256 key pair in IndexedDB. The private key is
   non-exportable. Home publishes the uncompressed public key as lowercase hex
   through `publishHomeKey`. The helper retains the key in memory. Breezyfin
   reads it through `homePairingKey`. Both calls require the expected caller.
2. Compare the first eight SHA-256 digest bytes of the raw public key as
   hexadecimal groups on both screens. Enable pins the key to this installation.
   Disable removes the pin and preserves individual grants. Neither action
   changes the active account. Reopen Home Media settings after helper restart
   to publish the key again. A new Home key requires a new comparison.
3. For `match-home`, registration can add a helper-only `proof` with integer
   `time` in Unix milliseconds and lowercase hex `signature`. Sign the UTF-8
   JSON array `[version,action,profilePolicy,requestId,serverId,userId,itemId,serverUrl,time]`
   with Web Crypto ECDSA SHA-256. Use the 64-byte raw signature. The helper
   returns the proof on exact consumption. Launch parameters and the consume
   request still contain only the eight playback fields.
4. Breezyfin verifies the signature against the pinned key. Before activation,
   it requires a signature age of 0 to less than 30000 ms, the same pin,
   a live verified target session, a current grant for that session and server,
   and an unused request ID. Keep the last 128 automatic receipts in local
   storage. A receipt write failure requires confirmation. Retry and login
   also require confirmation on mismatch. The same Player and group guards apply.
5. A missing or invalid proof cannot skip confirmation. Failed intent verification
   stops playback. Linking alone never grants switching permission. See [explicit batch consent](PROFILE_LINK.md#batch-link-and-permission-confirmation-v3).

## Independent profile authorization

See [Home profile link v1](PROFILE_LINK.md). The launch inbox also accepts
profile requests. Profile requests must never start playback or change the
active Breezyfin account.
