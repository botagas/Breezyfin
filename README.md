<p align="center">
<img src="./images/Breezyfin_main.png" alt="Breezyfin">
</p>

<p align="center">
  <a href="https://github.com/botagas/Breezyfin/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/botagas/Breezyfin?style=flat-square&logo=github&label=Stars"></a>
  <a href="https://github.com/botagas/Breezyfin/releases"><img alt="GitHub release downloads" src="https://img.shields.io/github/downloads/botagas/Breezyfin/total?style=flat-square&logo=github&label=Downloads"></a>
  <a href="#supported-tvs"><img alt="Supported: webOS 22 and newer" src="https://img.shields.io/badge/webOS-22%2B-0077aa?style=flat-square"></a>
  <a href="./LICENSE"><img alt="License" src="https://img.shields.io/github/license/botagas/Breezyfin?style=flat-square&label=License"></a>
  <a href="https://github.com/botagas/Breezyfin/releases/latest"><img alt="Latest stable version" src="https://img.shields.io/github/v/release/botagas/Breezyfin?style=flat-square&label=Stable&sort=semver"></a>
  <a href="https://github.com/botagas/Breezyfin/blob/develop/package.json"><img alt="Develop version" src="https://img.shields.io/github/package-json/v/botagas/Breezyfin/develop?style=flat-square&label=Develop"></a>
</p>


<h1>
  <img src="./images/Breezyfin_logo_transparent.png" width="32px" alt="Logo of Breezyfin">
  Breezyfin for webOS
</h1>

Breezyfin is a Jellyfin client for LG webOS TVs. It uses Enact Sandstone and supports
both 5-way navigation and the LG Magic Remote pointer.

JellySee, AndroidTV-FireTV, Moonfin, and ElegantFin inspired parts of Breezyfin's design.

## Supported TVs

| webOS version | Support |
| --- | --- |
| webOS 22 (webOS 7) and newer | Supported |
| webOS 6 | Experimental. Not verified on a physical TV. |
| webOS 5 and older | Unsupported |

> [!IMPORTANT]
> Breezyfin can install on an unsupported TV but display a black screen at startup.

To check the [webOS version](https://www.lg.com/us/support/help-library/how-to-set-the-startup-screen-on-your-lg-tv-CT10000018-20155412183664),
press **Settings** or **Mute** three times in succession on the remote. Look for the
webOS platform version, not the TV firmware version.

## Features

- Movie and series browsing, Continue Watching, and a native Jellyfin Likes Watchlist
- Direct Play, Direct Stream, and transcoding, with consent before HDR/Dolby Vision quality downgrades
- Audio track selection and client-rendered text and bitmap subtitles with appearance controls
- Saved servers and accounts, with password and Jellyfin Quick Connect sign-in
- Classic and Elegant themes, performance modes, and an inactivity screensaver
- Native Jellyfin SyncPlay
- Built-in diagnostics and logs for troubleshooting

### Optional integrations

You can use the built-in Home view, Jellyfin Likes Watchlist, playback, and native
SyncPlay without any of these integrations.

| Integration | Additional functionality | Availability |
| --- | --- | --- |
| Breezyfin Home | [Link profiles](PROFILE_LINK.md) and [start playback](HOME_LAUNCH.md) with confirmation or optional automatic account switching | Not yet public |
| Breezyfin Jellyfin Plugin | Additional Home sections, Watchlist insights, Discovery, and Calendar | Not yet public |
| JellyWatchParty | Watch-party rooms | Requires a compatible server integration |

**My Requests** uses the Breezyfin plugin when available. Without it, Breezyfin can
find requests if your library has matching user request tags.

## Installation

### Homebrew Channel

Open Homebrew Channel on your TV, search for **Breezyfin** in the official catalog,
and select **Install**.

### Manual installation

1. Download the `.ipk` file from the [latest stable release](https://github.com/botagas/Breezyfin/releases/latest).
2. Install the package with webOS Dev Manager or another compatible webOS installation tool.

### Development builds

> [!WARNING]
> Development builds can contain incomplete features, regressions, or breaking changes.

1. In Homebrew Channel, open **Repositories > Manage Repositories**.
2. Add this repository URL:

   `https://raw.githubusercontent.com/botagas/Breezyfin/develop/homebrew-dev.json`

3. Refresh repositories.
4. Install Breezyfin from the newly added source.

## Screenshots

> [!NOTE]
> Some screenshots, including **Watchlist Progress**, show optional integrations
> that are not yet publicly available.

<img alt="Home Screen View" src="/images/HomeView.png" />
<img alt="Library Screen View" src="/images/LibraryView.png" />
<img alt="Watchlist Progress" src="/images/Watchlist-Progress.png">
<img alt="Media Details Overview" src="/images/MediaDetails_1.png" />
<img alt="Media Details Overview 2" src="/images/MediaDetails_2.png" />
<img alt="Media Details Overview 3" src="/images/MediaDetails_3.png" />
<img alt="Player Screen View" src="/images/PlayerView.png" />
<img alt="Switch User View" src="/images/SwitchUserView.png" />

> [!NOTE]
> Images shown in Breezyfin are sourced from a sample media library and are used solely to demonstrate the application’s functionality and user interface. Breezyfin and the Jellyfin project are not affiliated with, sponsored by, or endorsed by the owners, creators, distributors, or other rights holders of the featured media. All trademarks, artwork, images, and other featured content remain the property of their respective rights holders. Their inclusion does not imply any association with or endorsement of Breezyfin or the Jellyfin project.

## FAQ

<details>
<summary><b>Why does Breezyfin show a black screen when I open it?</b></summary>

Check the [supported TV versions](#supported-tvs) first. On a supported TV, restart
the TV and try again. If the screen stays black, try reinstalling the
[latest stable release](https://github.com/botagas/Breezyfin/releases/latest).

If the TV reports a memory shortage, see [LG's app startup guide](https://www.lg.com/us/support/help-library/lg-tv-memory-shortage-error-app-won-t-run-CT10000018-20154522128317).

</details>

<details>
<summary><b>What can I try if Breezyfin stops working correctly after an update?</b></summary>

If you see **Something went wrong**, select **Back** or **Return Home**. For a
playback error, try **Retry**.

If the problem persists and you can open **Settings > Diagnostics**, save any
relevant logs before clearing data. Both options reset local preferences and logs.

- **Wipe Cache (Keep Login)** preserves saved servers and sign-in information.
- **Wipe App Cache** also removes saved servers and sign-in information. You will
  need to reconnect and sign in again.

</details>

<details>
<summary><b>Where can I download the Breezyfin Jellyfin Plugin?</b></summary>

The plugin is still in development. There is no public download or installation
manifest yet. A public release is planned, but no date has been set.

</details>

<details>
<summary><b>How do I report a bug?</b></summary>

[Open an issue](https://github.com/botagas/Breezyfin/issues/new) with your TV model,
webOS version, Breezyfin version, Jellyfin server version, and steps to reproduce the
problem. Include relevant media details, screenshots, or logs if available.

If the app opens, turn on **Settings > Diagnostics > Enable Diagnostics**, reproduce
the problem, then open **Logs**. Remove private details such as access tokens and
server addresses before sharing logs or screenshots.

</details>

<details>
<summary>
<b>Do you plan to release the client on other platforms besides webOS?</b>
</summary>

No. webOS has platform-specific behavior that does not apply to most other targets. I can test Breezyfin extensively on an LG TV, so the project will remain exclusive to webOS.
</details>

<details>
<summary>
<b>Is the app vibecoded?</b>
</summary>
AI assistance is now a substantial part of the development process. I use it because I do not have enough time to implement the entire application by hand.

I keep the application modular so that I can review and track changes. The repository also contains strict architecture, testing, and design rules for every contributor, including AI agents. This is my first webOS project, and the platform has many constraints that need explicit handling. Limiting the project to webOS keeps that scope manageable.
</details>

<details>
<summary>
<b>How long will you continue to develop the app?</b>
</summary>
I primarily use LG TVs, so I plan to support Breezyfin while it remains useful to me. AI assistance does not change that motivation.
</details>

<details>
<summary>
<b>How do you test Breezyfin before a release?</b>
</summary>
Before each release, I test the affected behavior in the webOS Simulator. I then run the same checks on a TV. A successful candidate is published to the `develop` branch for continued testing. After the `develop` build remains stable on my TV and testers' TVs, I promote it to the stable release channel. Some urgent fixes can use a shorter validation cycle.

If you find a problem, report it in GitHub Issues and include enough information to reproduce it.
</details>

## Development and contributing

Contributions, bug reports, and feature suggestions are welcome.

- [Development guide](./DEVELOPING.md): local setup, builds, and code conventions
- [Components](./COMPONENTS.md), [views](./VIEWS.md), [helpers](./HELPERS.md), and [themes](./THEMES.md)
- [Quality and audits](./QUALITY.md), [compatibility workarounds](./WORKAROUNDS.md), and [testing](./CHECKS.md)
- [Roadmap](./TODOS.md) and [Homebrew release workflow](./docs/homebrew-release-flow.md)

## License

Breezyfin is licensed under [`GPL-3.0-only`](./LICENSE). Third-party components
and packaged assets remain under their respective licenses, listed in
[`THIRD_PARTY_NOTICES.txt`](./THIRD_PARTY_NOTICES.txt).

## Credits

- Built with [Enact Sandstone](https://github.com/enactjs/sandstone)
- Uses [Jellyfin SDK](https://github.com/jellyfin/sdk)

## Disclaimer

Nowadays, I use AI assistance for a significant part of Breezyfin's development. I created the initial versions myself, but the project's scope and complexity eventually exceeded the time that I could give to manual implementation. I now direct the work, review the code, and test the resulting behavior on the webOS Simulator and real TVs.

I have experience with Python and basic HTML/CSS, but I do not claim expert knowledge of every system in this project. Breezyfin remains primarily a personal project that aims to provide a responsive Jellyfin client for webOS. As such, I'm often finding myself guiding the AI, verifying and testing the changes, and trying to prevent it from conquering the world. Reports, reviews, and specific improvement suggestions are welcome.

### Playback from Breezyfin Home

Install the matching Home app and helper. Each card needs a one-use playback request.
If verification fails, return to Home and select the card again.

Open **Settings → Integrations** to manage Breezyfin Home playback permissions
on this TV. Select **Allow** for the active account or opt in when confirming
a switch. **Revoke** removes one permission. **Revoke all permissions** covers
all saved servers. Automatic switching defaults to Off. Linking alone does not grant permission.

To enable automatic switches, select Breezyfin in Home → Settings → Media.
Note the pairing code. In Breezyfin → Settings → Integrations, select
**Automatic switching Off**. Choose **Enable** only if the codes match.
Anyone using paired Home can play as an allowed profile and change its watch
history. Disable automatic switching to ask again without deleting permissions.
If Home storage changes, disable the old pairing and compare the new code.

When Breezyfin asks to switch saved profiles on the same server, check the two
portraits and select **Switch account**. Breezyfin opens the item with that
profile's watch history and keeps the profile active. **Cancel** or Back
keeps your original account. Stop playback and leave group sessions before
switching. Missing or expired sign-ins require manual authentication.

### Experimental Home profile linking

Sign in to the desired account and stop playback. In Breezyfin Home, open
**Home profiles → Link from Breezyfin**. Compare the code before you approve.
Home receives its own sign-in. Anyone with the TV remote can use a saved Home
profile. See [the profile linking contract](PROFILE_LINK.md).

A v2-capable Home can request up to three saved accounts from the active
server in one visit. Select profiles, choose **Review**, compare the numbered
codes with Home and approve. Home saves only verified sessions after confirmation.
The active Breezyfin account stays selected. See [batch linking](PROFILE_LINK.md#batch-profile-link-v2).

With [batch linking v3](PROFILE_LINK.md#batch-link-and-permission-confirmation-v3),
select **Allow automatic playback switching for selected profiles** to opt in.
Compare the pairing code if prompted. Review the selected accounts and choose
**Approve and allow**. Choose **Save profiles** in Home. Breezyfin opens briefly
to verify the saved accounts. Home then displays each result. Leave the option
clear to keep existing permissions unchanged. Cancelling before Save adds no
permissions. If Home shows **Unconfirmed**, check **Settings → Integrations**
before retrying. The linked profile remains saved in Home.
