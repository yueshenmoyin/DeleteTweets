# Safe X Post/Reply Deleter

A local-only Chrome extension for deleting your own X/Twitter posts and replies from your official X archive.

## Why This Version Is Conservative

I reviewed several existing open-source projects before writing this:

- `lucahammer/tweetXer`: useful endpoint reference, but too broad for this extension because it also handles likes, DMs, bookmarks, and unfollowing.
- `devio/de-x`: small and BSD-licensed, but it asks users to copy session headers into a file.
- `techleadhd/XDelete`: simple DOM automation, but no clear license and it only handles content currently loaded on the profile.
- `bgwastu/deletex`: good archive-based idea, but it is a larger web app and GPL-licensed.

This project is written from scratch with a narrower scope: posts and replies only.

## Security Model

- No account password prompt.
- No remote scripts.
- No third-party dependencies.
- No analytics.
- No `chrome.cookies` permission.
- No `chrome.storage`, `localStorage`, `sessionStorage`, or IndexedDB.
- No data upload. The archive file is parsed in the popup and held in memory only.
- Extension permissions are limited to `activeTab` plus content scripts on `https://x.com/*` and `https://twitter.com/*`.
- Delete requests are sent only from the active X/Twitter page to X/Twitter's own `DeleteTweet` endpoint using the browser's current logged-in session.

Run the local safety check with:

```powershell
npm run security:check
```

## Install

1. Open Chrome and go to `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select this folder: `D:\Projects\Projects\Deletetweets`.
5. Open `https://x.com/your-username/with_replies` and make sure you are logged in.
6. Open the extension popup, choose `tweets.js` from your X archive, confirm, then start.

## Where to Find `tweets.js`

`tweets.js` is inside your official X archive. To get it:

1. Open X in your browser and log in.
2. Click **More** in the left sidebar.
3. Go to **Settings and privacy**.
4. Choose **Your account**.
5. Click **Download an archive of your data**.
6. Enter your password and complete the email or phone verification.
7. Click **Request data**.
8. Wait for X to send an email or in-app notification that the archive is ready.
9. Download the `.zip` archive and unzip it.
10. In the extracted folder, choose this file in the extension popup:

```text
data/tweets.js
```

Some archives also include:

```text
data/tweet-headers.js
```

Prefer `tweets.js` because it can distinguish posts, replies, and reposts. `tweet-headers.js` only contains IDs, so the extension cannot separate reposts from posts/replies when that file is used.

Official X help page: https://help.x.com/en/managing-your-account/how-to-download-your-x-archive

## Verify

```powershell
npm run verify
```

This runs parser/request tests and the security scanner.
