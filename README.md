# Teledeck

Single-owner Next.js app for Telegram bot chats. Uses Teleproto over MTProto, Neon Postgres and a Render Node web service. Requires Node 22.14+ and npm.

## Connect

Copy .env.example to .env.local. Set DATABASE_URL to your dedicated Neon pooled connection string with TLS. Set ADMIN_PASSWORD to a unique random password of 16+ characters. Set SESSION_SECRET to a separate random value of at least 32 characters. Generate it using the command below. Keep this value stable across deploys.

    node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
    npm ci
    npm test
    npm run build
    npm run dev

Open http://localhost:3000/admin. Log in as admin. Use your own API ID and hash from https://my.telegram.org/apps and your phone number with country code. Enter the Telegram sign-in code and, when requested, your Telegram two-step password. Only enter them on your own trusted instance. Never send them to anyone in chat. The account must already exist. Use HTTPS in production.

The first sync starts after login. Open /bots and click Sync bots to refresh. This reads direct bot dialogs, including archived chats. Deleted chats cannot be rediscovered by sync. Bots without a public username are listed by ID and cannot be published. This does not query BotFather. The icon tiles are local illustrations. Favorites live in this browser. Telegram links open t.me.

## Add a bot by username

On /admin or /bots, enter @username, username or a t.me/username profile URL and select Add bot. Telegram verifies the account is a bot without sending it a message. The app merges aliases and duplicate results by Telegram user ID. Saved entries survive sync even without a conversation. To remove one, click the Custom badge under My bots. This does not delete any Telegram chat. Bots with an existing chat remain in the synced list. Adding a bot never enables public access by itself.

## Browser homepage

Visiting / automatically requests https://gmailfarmer.com/miniapp/ inside a sandboxed frame. Enter a website or search terms in the address bar, open up to ten tabs, or use the navigation arrows to revisit addresses entered in the current tab. The Google shortcut and google.com use Google's embeddable search homepage. Web searches from the address bar and New tab search box go directly to Google. Choose Bing or Wikipedia to repeat that query with another provider. Bengali queries use Bengali Wikipedia. The Edit search button returns the query to the address bar. Search providers can show verification challenges or decline requests, depending on the visitor's network. The frame cannot open pop-ups or navigate the outer page. Browser security rules prevent reading cross-origin in-frame navigation. Sites that reject embedding, require a particular client, or require unrestricted third-party cookies may not work. Use the Chat link to return to /chat.

The Gmail Farmer frame starts automatically. A browser can emit a load event even when it has refused a frame. The site waits 3.5 seconds for a web_app_ready message from that frame and the exact expected origin before offering Retry here and View original page. The latter reveals the original frame even when no signal arrives. This readiness hint neither signs the visitor in nor provides Telegram launch data. A working page that does not emit the event also requires manual viewing.

The homepage check fetches only the fixed public start URL from the server and reports errors or explicit framing restrictions. It never relays page content, credentials or a visitor-supplied URL. A server check can differ from the visitor's result. For a blocked site, its operator must allow this deployment as an embedding origin and support use from a regular browser.

## Public chat

The chat page (/chat) is public. Account setup and the bot directory remain private on /admin and /bots. After upgrading, click Sync bots once to load permanent Telegram IDs. On /admin choose a bot, confirm the shared account risk and click Enable public chat. To stop access, use Turn off chat. A sync also disables sharing if the selected bot disappears from the combined list or is no longer eligible. A changed configuration invalidates already open chat pages.

Anyone on the internet can submit text and commands using the owner's identity while sharing is enabled. Use a dedicated, non-sensitive bot and Telegram account. All users share one Telegram conversation and any memory, credits, permissions or personal data the bot can access. The bot can disclose that information or act on commands. Never enable a bot with account management, payment, admin, secrets or private history features. Blocking a few well-known sensitive bots is not a general safety check.

Visitors can send text or one static JPEG, PNG or WebP photo at a time, with an optional caption (up to 1,000 characters). Use the image button or paste an image in the message field. Photos are limited to 10 MiB, 50 megapixels and a 20:1 aspect ratio. The server checks them in memory, removes metadata, applies orientation and resizes to at most 2,560 pixels per side before sending a JPEG to Telegram. Photos are not saved in Neon. The account owner and selected bot receive them in the shared conversation.

The server serializes sends and caps them at one per six seconds and 90 per hour across visitors. These limits are stored in teledeck_chat_limits. By default only directly linked replies from the configured bot are shown. Bots that send standalone replies need the separate opt-in. That option can expose delayed responses from other users. Replies are collected for roughly 20 seconds. Messages can include inline callbacks, HTTP(S) links, copy buttons and reply keyboards. Published bot commands are requested after the first message and /start. A callback is tied to a visitor's HTTP-only cookie, the exact menu and the current public bot for up to 30 minutes. Menu edits, alerts and matching follow-ups are displayed. Telegram actions requiring an identity, contact, location, payment, password, mini app or other native features are disabled. Incoming media is not forwarded. Normal callbacks can still act with the bot permissions of the shared account. Test with a non-sensitive bot. Messages stay in Telegram and may be retained by the bot. The website keeps the displayed conversation in browser memory until reload.

## Customize the public chat

Select the bot on /admin, then choose **Customize buttons & text**. Settings are stored per Telegram bot ID in the encrypted account record. Saving does not publish a bot or send messages. To preview, paste a sample or choose **Load recent replies**. This reads up to 15 incoming bot messages from the latest 40 messages and the published command names. Samples are returned only to the signed-in admin and are not stored in Neon. Avoid copying private content into public fields.

- The public chat and status API omit the selected bot’s profile, username and previous information banner. Existing greetings stay hidden unless you enable a custom greeting. The Privacy link opens a separate page explaining how messages are shared. The Start chat button sends /start.
- The server strips direct references to the configured username and aliases and lines containing only the bot’s display name. Buttons that would expose these references are suppressed. Review the bot’s own prose and external links separately. It can still describe itself or include identifying details in a sentence. Use the text filters below for those cases.
- Choose **Hide selected buttons** or **Show only selected buttons**. Click labels or enter one exact label per line, including emoji. Matching ignores capitalization and applies across inline menus, reply keyboards, commands and the /start shortcut. With an empty allowlist all buttons disappear. These display rules do not block commands typed manually.
- Use **Hide matching lines** or **Keep only matching lines** to match any listed phrase within a line, ignoring capitalization. Then add up to 12 literal, case-sensitive text edits in order. Leave the replacement blank to remove a phrase. Filters apply to reply text, edited messages, callback notices, command descriptions and keyboard hints. They do not censor link targets or copied values. Hide those buttons separately when needed.
- Review the preview and choose **Save customization**. Reload open chats for the new version. To remove all rules for the selected bot choose **Reset to defaults** then save. The original Telegram messages and buttons stay unchanged.

## Render Blueprint

Push this project (including the generated package-lock.json, excluding .env.local) to a private Git repository. In Render choose New > Blueprint, select the repository and render.yaml. Enter DATABASE_URL and ADMIN_PASSWORD. Render generates SESSION_SECRET. Use the HTTPS service URL. Free instances can sleep. The first request may take longer. Make sure the service can reach Telegram's data centers over TCP or secure WebSocket. If the free plan is unavailable select an available plan in render.yaml before deploying.

## Privacy and operations

Use a dedicated Neon database or database role with permission to create the teledeck_state table. The server creates it automatically. The session grants access to the entire Telegram account. Protect the hosting account, source code and secrets accordingly. Session, API credentials and bot snapshot are stored together using AES-256-GCM. Telegram login code and two-step password are never persisted. Pending login data expires after ten minutes and is cleared on the next authorized request. A sync reads dialogs from Telegram but does not store message text. The admin cookie is HTTP-only, signed and expires after eight hours. Changing ADMIN_PASSWORD invalidates existing cookies. Sign out clears the local admin cookie. Disconnect Telegram signs the Telegram session out and clears the Neon record. If the session key is lost or disconnect fails, revoke Teledeck in Telegram Settings > Devices and delete the teledeck_state row before starting over.
