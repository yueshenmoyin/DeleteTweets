const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildDeleteTweetRequest,
  parseArchiveText
} = require("../src/shared");

test("parseArchiveText keeps posts and replies from tweets.js and excludes retweets", () => {
  const archive = `window.YTD.tweets.part0 = ${JSON.stringify([
    {
      tweet: {
        id_str: "111",
        full_text: "plain post",
        created_at: "Mon Jan 01 00:00:00 +0000 2024"
      }
    },
    {
      tweet: {
        id_str: "222",
        full_text: "reply body",
        in_reply_to_status_id_str: "100",
        created_at: "Tue Jan 02 00:00:00 +0000 2024"
      }
    },
    {
      tweet: {
        id_str: "333",
        full_text: "RT @someone: repost",
        created_at: "Wed Jan 03 00:00:00 +0000 2024"
      }
    }
  ])}`;

  const result = parseArchiveText(archive);

  assert.deepEqual(result.ids, ["111", "222"]);
  assert.equal(result.source, "tweets");
  assert.equal(result.stats.posts, 1);
  assert.equal(result.stats.replies, 1);
  assert.equal(result.stats.retweetsSkipped, 1);
  assert.deepEqual(result.warnings, []);
});

test("parseArchiveText accepts tweet_headers.js and warns that types cannot be separated", () => {
  const archive = `window.YTD.tweet_headers.part0 = ${JSON.stringify([
    { tweet: { tweet_id: "444" } },
    { tweet: { tweet_id: "555" } },
    { tweet: { tweet_id: "444" } }
  ])}`;

  const result = parseArchiveText(archive);

  assert.deepEqual(result.ids, ["444", "555"]);
  assert.equal(result.source, "tweet_headers");
  assert.equal(result.stats.headers, 2);
  assert.match(result.warnings[0], /cannot separate posts/);
});

test("parseArchiveText rejects unsupported archive files", () => {
  assert.throws(
    () => parseArchiveText("window.YTD.like.part0 = []"),
    /Unsupported archive file/
  );
});

test("parseArchiveText rejects malformed JSON", () => {
  assert.throws(
    () => parseArchiveText("window.YTD.tweets.part0 = not-json"),
    /Could not parse archive JSON/
  );
});

test("buildDeleteTweetRequest targets only the supplied X origin and browser session", () => {
  const request = buildDeleteTweetRequest({
    origin: "https://x.com",
    tweetId: "1234567890",
    csrfToken: "csrf-token"
  });

  assert.equal(
    request.url,
    "https://x.com/i/api/graphql/VaenaVgh5q5ih7kvyVjgtg/DeleteTweet"
  );
  assert.equal(request.options.method, "POST");
  assert.equal(request.options.credentials, "include");
  assert.equal(request.options.headers["x-csrf-token"], "csrf-token");
  assert.ok(request.options.headers.authorization.startsWith("Bearer "));
  assert.equal(request.options.headers.cookie, undefined);
  assert.deepEqual(JSON.parse(request.options.body), {
    variables: {
      tweet_id: "1234567890",
      dark_request: false
    },
    queryId: "VaenaVgh5q5ih7kvyVjgtg"
  });
});

test("buildDeleteTweetRequest rejects invalid tweet IDs", () => {
  assert.throws(
    () =>
      buildDeleteTweetRequest({
        origin: "https://x.com",
        tweetId: "not-an-id",
        csrfToken: "csrf-token"
      }),
    /Invalid tweet ID/
  );
});
