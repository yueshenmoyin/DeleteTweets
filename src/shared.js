(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.SafeXDeleteShared = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const ARCHIVE_PREFIX = /^\s*window\.YTD\.([A-Za-z_]+)\.part\d+\s*=\s*/;
  const TWEET_ID = /^\d{1,25}$/;
  const DELETE_TWEET_QUERY_ID = "VaenaVgh5q5ih7kvyVjgtg";
  const PUBLIC_BEARER =
    "Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA";

  function parseArchiveText(text) {
    const parsed = parseArchiveJson(text);

    if (parsed.source === "tweets" || parsed.source === "tweet") {
      return parseTweets(parsed.source, parsed.data);
    }

    if (parsed.source === "tweet_headers") {
      return parseTweetHeaders(parsed.data);
    }

    throw new Error(
      "Unsupported archive file. Use tweets.js or tweet-headers.js."
    );
  }

  function parseArchiveJson(text) {
    const sourceMatch = text.match(ARCHIVE_PREFIX);
    const source = sourceMatch ? sourceMatch[1] : "json";
    const jsonText = sourceMatch ? text.slice(sourceMatch[0].length) : text;
    const trimmed = jsonText.trim().replace(/;\s*$/, "");

    try {
      return {
        source,
        data: JSON.parse(trimmed)
      };
    } catch (_error) {
      throw new Error("Could not parse archive JSON.");
    }
  }

  function parseTweets(source, data) {
    if (!Array.isArray(data)) {
      throw new Error("Archive data must be an array.");
    }

    const ids = [];
    const seen = new Set();
    const stats = {
      posts: 0,
      replies: 0,
      retweetsSkipped: 0,
      invalidSkipped: 0,
      headers: 0
    };

    for (const item of data) {
      const tweet = item && item.tweet;
      const id = tweet && tweet.id_str;
      if (!isTweetId(id)) {
        stats.invalidSkipped++;
        continue;
      }

      const text = tweet.full_text || tweet.text || "";
      if (text.startsWith("RT @")) {
        stats.retweetsSkipped++;
        continue;
      }

      if (tweet.in_reply_to_status_id_str || tweet.in_reply_to_user_id_str) {
        stats.replies++;
      } else {
        stats.posts++;
      }

      addUnique(ids, seen, id);
    }

    return {
      source,
      ids,
      stats,
      warnings: []
    };
  }

  function parseTweetHeaders(data) {
    if (!Array.isArray(data)) {
      throw new Error("Archive data must be an array.");
    }

    const ids = [];
    const seen = new Set();
    const stats = {
      posts: 0,
      replies: 0,
      retweetsSkipped: 0,
      invalidSkipped: 0,
      headers: 0
    };

    for (const item of data) {
      const id = item && item.tweet && item.tweet.tweet_id;
      if (!isTweetId(id)) {
        stats.invalidSkipped++;
        continue;
      }

      addUnique(ids, seen, id);
    }

    stats.headers = ids.length;

    return {
      source: "tweet_headers",
      ids,
      stats,
      warnings: [
        "tweet-headers.js cannot separate posts from replies or reposts; every valid ID in the file will be queued."
      ]
    };
  }

  function addUnique(ids, seen, id) {
    if (seen.has(id)) return;
    seen.add(id);
    ids.push(id);
  }

  function isTweetId(value) {
    return typeof value === "string" && TWEET_ID.test(value);
  }

  function buildDeleteTweetRequest({ origin, tweetId, csrfToken }) {
    if (!isTweetId(tweetId)) {
      throw new Error("Invalid tweet ID.");
    }

    if (!csrfToken) {
      throw new Error("Missing X CSRF token.");
    }

    const safeOrigin = normalizeXOrigin(origin);
    const body = {
      variables: {
        tweet_id: tweetId,
        dark_request: false
      },
      queryId: DELETE_TWEET_QUERY_ID
    };

    return {
      url: `${safeOrigin}/i/api/graphql/${DELETE_TWEET_QUERY_ID}/DeleteTweet`,
      options: {
        method: "POST",
        mode: "cors",
        credentials: "include",
        referrerPolicy: "strict-origin-when-cross-origin",
        headers: {
          authorization: PUBLIC_BEARER,
          "content-type": "application/json",
          "x-csrf-token": csrfToken,
          "x-twitter-active-user": "yes",
          "x-twitter-auth-type": "OAuth2Session"
        },
        body: JSON.stringify(body)
      }
    };
  }

  function normalizeXOrigin(origin) {
    if (origin === "https://x.com" || origin === "https://twitter.com") {
      return origin;
    }

    throw new Error("Unsupported X origin.");
  }

  return {
    buildDeleteTweetRequest,
    parseArchiveText,
    isTweetId,
    normalizeXOrigin
  };
});
