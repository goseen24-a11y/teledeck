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

The first sync starts after login. Open / and click Sync bots to refresh. This reads direct bot dialogs, including archived chats. Deleted chats and bots without a valid public username are excluded. This does not query BotFather. The icon tiles are local illustrations. Favorites live in this browser. Telegram links open t.me.

## Render Blueprint

Push this project (including the generated package-lock.json, excluding .env.local) to a private Git repository. In Render choose New > Blueprint, select the repository and render.yaml. Enter DATABASE_URL and ADMIN_PASSWORD. Render generates SESSION_SECRET. Use the HTTPS service URL. Free instances can sleep. The first request may take longer. Make sure the service can reach Telegram's data centers over TCP or secure WebSocket. If the free plan is unavailable select an available plan in render.yaml before deploying.

## Privacy and operations

Use a dedicated Neon database or database role with permission to create the teledeck_state table. The server creates it automatically. The session grants access to the entire Telegram account. Protect the hosting account, source code and secrets accordingly. Session, API credentials and bot snapshot are stored together using AES-256-GCM. Telegram login code and two-step password are never persisted. Pending login data expires after ten minutes and is cleared on the next authorized request. A sync reads dialogs from Telegram but does not store message text. The admin cookie is HTTP-only, signed and expires after eight hours. Changing ADMIN_PASSWORD invalidates existing cookies. Sign out clears the local admin cookie. Disconnect Telegram signs the Telegram session out and clears the Neon record. If the session key is lost or disconnect fails, revoke Teledeck in Telegram Settings > Devices and delete the teledeck_state row before starting over.
