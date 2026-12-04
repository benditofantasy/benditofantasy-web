/**
 * Recurring social -> gameweek sync, same spirit as sync-latest-podcast.mjs:
 * a deterministic, non-AI script a cron workflow runs on a schedule, never
 * guessing at content.
 *
 *   node scripts/sync-social-posts.mjs [--dry-run]
 *
 * Bluesky is the live source and needs no auth at all: its AT Protocol public
 * AppView (public.api.bsky.app) lists a public account's posts from just the
 * handle, like yt-dlp does for YouTube. Set `blueskyHandle` in
 * content/social-sync-config.json and it runs.
 *
 * Threads and Instagram are optional and dormant until configured: unlike
 * Bluesky they require a real access token from a Meta developer app linked to
 * @benditofantasy — there is no open way to list either account's posts. Until
 * THREADS_ACCESS_TOKEN / IG_ACCESS_TOKEN are set (as repo secrets in CI, or
 * local env vars for a manual run) and social-sync-config.json has the matching
 * numeric user id, this script no-ops cleanly for that platform, same as the
 * podcast script does when no playlist is configured.
 *
 * A social post has no gameweek number to parse out of it the way a podcast
 * title does, so new posts are attached to the gameweek FPL reports as current
 * (is_current; newest file at or before it, since rows are often made ahead) as a fresh `social` tile — `orderTilesByRecency` (lib/types) then puts
 * it wherever its real timestamp puts it once the site reads it. The exception
 * is `specialRouting` in social-sync-config.json: a post whose text carries a
 * routed hashtag (e.g. #Mundial2026) files into that special row instead.
 *
 * Does NOT touch git — that's the CI workflow's job
 * (.github/workflows/sync-social-posts.yml).
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, "content", "social-sync-config.json");
const STATE_PATH = path.join(ROOT, "content", "social-sync-state.json");
const GAMEWEEKS_DIR = path.join(ROOT, "content", "gameweeks");
const SPECIALS_DIR = path.join(ROOT, "content", "specials");

const DRY_RUN = process.argv.includes("--dry-run");

function log(...args) {
  console.log(...args);
}

function loadConfig() {
  return JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
}

/**
 * The watermark: an ISO timestamp; only posts created strictly after it are
 * imported. Seeded once (see scripts note / `lastSyncedAt`) to the newest
 * existing post so history is treated as already-seen, then advanced each run.
 */
function loadState() {
  if (!fs.existsSync(STATE_PATH)) return { lastSyncedAt: "" };
  return JSON.parse(fs.readFileSync(STATE_PATH, "utf8"));
}

function saveState(state) {
  if (DRY_RUN) return;
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2) + "\n");
}

/** Every live-row file a social tile could live in: gameweeks + specials. */
function contentRowFiles() {
  const files = [];
  for (const dir of [GAMEWEEKS_DIR, SPECIALS_DIR]) {
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith(".json") || file.includes("template")) continue;
      files.push(path.join(dir, file));
    }
  }
  return files;
}

function existingPostUrls() {
  const urls = new Set();
  const collect = (tile) => {
    if (tile.payload?.postUrl) urls.add(tile.payload.postUrl);
    (tile.slides ?? []).forEach(collect);
  };
  for (const file of contentRowFiles()) {
    const row = JSON.parse(fs.readFileSync(file, "utf8"));
    row.tiles.forEach(collect);
  }
  return urls;
}

const gwNumber = (f) => Number(f.match(/^gw-(\d+)\.json$/)?.[1] ?? -1);

function gameweekFiles() {
  return fs
    .readdirSync(GAMEWEEKS_DIR)
    .filter((f) => /^gw-\d+\.json$/.test(f))
    .sort((a, b) => gwNumber(a) - gwNumber(b));
}

/**
 * The gameweek FPL says is in play right now (is_current), or null if the API
 * can't be reached. Editorial rows are often created a gameweek AHEAD (a
 * captain poll, a podcast), so "highest-numbered file" is not "this gameweek".
 */
async function currentGameweek() {
  try {
    const res = await fetch("https://fantasy.premierleague.com/api/bootstrap-static/", {
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const events = (await res.json()).events ?? [];
    return (events.find((e) => e.is_current) ?? events.find((e) => e.is_next))?.id ?? null;
  } catch (err) {
    log(`Could not read the current gameweek from FPL (${err.message}); using the newest file.`);
    return null;
  }
}

/** Row for the current gameweek; else the newest file at or before it; else the newest file. */
function latestGameweekFile(currentGw) {
  const files = gameweekFiles();
  if (files.length === 0) return null;
  if (currentGw == null) return files.at(-1);
  return files.filter((f) => gwNumber(f) <= currentGw).at(-1) ?? files.at(-1);
}

async function fetchBlueskyPosts(handle) {
  // AT Protocol's public AppView needs no app, login or token to read a
  // public account's posts — just the handle. `posts_no_replies` keeps the
  // feed to the account's own posts + reposts, not its reply chatter.
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(
    handle,
  )}&limit=15&filter=posts_no_replies`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Bluesky API error ${res.status}: ${await res.text()}`);
  const body = await res.json();
  const feed = body.feed ?? [];
  // A 200 with an empty feed for a configured, active account is a broken source
  // (renamed handle, actor-not-found soft error, API shape change) — not the
  // normal "nothing new" state. Fail loudly so the run goes red and the workflow
  // opens an alert issue. Check the raw feed, not the post-filter result: an
  // account whose recent window is all reposts filters to empty legitimately.
  if (feed.length === 0) {
    throw new Error(
      `Bluesky returned an empty feed for ${handle} — treating as a broken source, not "nothing new".`,
    );
  }
  return feed
    // Skip reposts of other people's content — we only surface our own posts.
    .filter((item) => !item.reason && item.post?.author?.handle === handle)
    .map(({ post }) => {
      const rkey = post.uri.split("/").pop();
      return {
        platform: "bluesky",
        id: rkey,
        postUrl: `https://bsky.app/profile/${post.author.handle}/post/${rkey}`,
        atUri: post.uri,
        cid: post.cid,
        text: post.record?.text ?? "",
        timestamp: post.record?.createdAt ?? post.indexedAt,
        // Every outbound link the post carries — the link-card embed, rich-text
        // link facets, and bare URLs in the text — so we can skip posts that
        // just point back to our own site (see linksToSite).
        links: outboundLinks(post),
      };
    });
}

/** All URLs a Bluesky post references: link-card embed + facets + text. */
function outboundLinks(post) {
  const links = [];
  const embed = post.embed;
  if (embed?.external?.uri) links.push(embed.external.uri);
  // recordWithMedia nests the external card one level down.
  if (embed?.media?.external?.uri) links.push(embed.media.external.uri);
  for (const facet of post.record?.facets ?? []) {
    for (const feature of facet.features ?? []) {
      if (feature.uri) links.push(feature.uri);
    }
  }
  for (const match of (post.record?.text ?? "").matchAll(/https?:\/\/[^\s]+/g)) {
    links.push(match[0]);
  }
  return links;
}

/** True if any of the post's links points at one of our own domains. */
function linksToSite(post, siteDomains) {
  if (!siteDomains?.length || !post.links?.length) return false;
  const needles = siteDomains.map((d) => d.replace(/^https?:\/\//, "").replace(/^www\./, "").toLowerCase());
  return post.links.some((link) => {
    let host;
    try {
      host = new URL(link).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
      return false;
    }
    return needles.some((n) => host === n || host.endsWith(`.${n}`));
  });
}

async function fetchThreadsPosts(userId, accessToken) {
  const fields = "id,permalink,text,timestamp";
  const url = `https://graph.threads.net/v1.0/${userId}/threads?fields=${fields}&access_token=${accessToken}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Threads API error ${res.status}: ${await res.text()}`);
  const body = await res.json();
  return (body.data ?? []).map((post) => ({
    platform: "threads",
    id: post.id,
    postUrl: post.permalink,
    text: post.text ?? "",
    timestamp: post.timestamp,
  }));
}

async function fetchInstagramPosts(userId, accessToken) {
  const fields = "id,permalink,caption,timestamp";
  const url = `https://graph.facebook.com/v19.0/${userId}/media?fields=${fields}&access_token=${accessToken}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Instagram API error ${res.status}: ${await res.text()}`);
  const body = await res.json();
  return (body.data ?? []).map((post) => ({
    platform: "instagram",
    id: post.id,
    postUrl: post.permalink,
    text: post.caption ?? "",
    timestamp: post.timestamp,
  }));
}

const DEFAULT_COVERS = [
  "/media/thumbnails/social-card-1.jpg",
  "/media/thumbnails/social-card-2.jpg",
];

/** How many social tiles already live in content — the rotation offset so a
 *  run picks up the cover sequence where the last one left off. */
function existingSocialTileCount() {
  let count = 0;
  const walk = (tile) => {
    if (tile.type === "social") count += 1;
    (tile.slides ?? []).forEach(walk);
  };
  for (const file of contentRowFiles()) {
    const row = JSON.parse(fs.readFileSync(file, "utf8"));
    row.tiles.forEach(walk);
  }
  return count;
}

/**
 * Where a post files: a special row when its text carries a routed hashtag
 * (config.specialRouting, case-insensitive), else the latest gameweek. A
 * routed target that doesn't exist on disk is broken config, not "nothing to
 * do" — throw so the run goes red and the workflow opens the alert issue.
 */
function targetRowFile(post, config, currentGw) {
  const text = (post.text ?? "").toLowerCase();
  for (const route of config.specialRouting ?? []) {
    if (!route.hashtag || !route.file) continue;
    if (!text.includes(route.hashtag.toLowerCase())) continue;
    const filePath = path.join(ROOT, route.file);
    if (!fs.existsSync(filePath)) {
      throw new Error(
        `specialRouting sends ${route.hashtag} posts to ${route.file}, but that file doesn't exist — fix or remove the route in social-sync-config.json.`,
      );
    }
    return filePath;
  }
  const fileName = latestGameweekFile(currentGw);
  return fileName ? path.join(GAMEWEEKS_DIR, fileName) : null;
}

function upsertSocialTile(tile, isoDate, filePath) {
  if (!filePath) {
    log("No gameweek file exists to attach a social tile to — skipping.");
    return false;
  }
  const row = JSON.parse(fs.readFileSync(filePath, "utf8"));
  row.tiles.push({ ...tile, date: isoDate });
  if (!DRY_RUN) fs.writeFileSync(filePath, JSON.stringify(row, null, 2) + "\n");
  log(`Updated ${path.basename(filePath)}: added ${tile.payload.platform} post ${tile.id}.`);
  return true;
}

async function syncPlatform(platform, config, synced, watermark, currentGw) {
  let posts;
  if (platform === "bluesky") {
    if (!config.blueskyHandle) {
      log(`bluesky: not configured (missing blueskyHandle) — skipping.`);
      return { changed: false, newest: watermark };
    }
    posts = await fetchBlueskyPosts(config.blueskyHandle);
  } else {
    const userId = platform === "threads" ? config.threadsUserId : config.instagramUserId;
    const accessToken =
      platform === "threads" ? process.env.THREADS_ACCESS_TOKEN : process.env.IG_ACCESS_TOKEN;
    if (!userId || !accessToken) {
      log(`${platform}: not configured (missing user id or access token) — skipping.`);
      return { changed: false, newest: watermark };
    }
    posts =
      platform === "threads"
        ? await fetchThreadsPosts(userId, accessToken)
        : await fetchInstagramPosts(userId, accessToken);
  }
  // The newest timestamp seen advances the watermark even for posts we skip,
  // so "start fresh" stays fresh: everything up to now is considered seen.
  const newest = posts.reduce(
    (max, p) => (p.timestamp && p.timestamp > max ? p.timestamp : max),
    watermark,
  );
  // First ever run (no watermark yet): establish the baseline and import
  // nothing — the account's whole existing history is treated as already-seen
  // (owner decision: start fresh). Every later run then imports only posts
  // made strictly after the watermark, and not already present in content.
  if (!watermark) {
    log(`${platform}: baseline established at ${newest || "(no posts)"} — importing nothing.`);
    return { changed: false, newest };
  }
  const fresh = posts.filter(
    (p) => p.timestamp && p.timestamp > watermark && !synced.has(p.postUrl),
  );
  // Drop our own site-promo posts: whenever we publish, we tend to post the
  // link on social to spread the word — surfacing those here would be a
  // circular, redundant loop (owner rule). A post is a promo if it links back
  // to one of our own domains (config.siteDomains).
  const newPosts = fresh.filter((p) => {
    if (linksToSite(p, config.siteDomains)) {
      log(`${platform}: skipping self-promo post ${p.id} (links to our own site).`);
      return false;
    }
    return true;
  });
  if (newPosts.length === 0) {
    log(`${platform}: nothing new.`);
    return { changed: false, newest };
  }

  // Rotate the branded cover cards so a strip of several posts doesn't look
  // identical (owner decision). card-1 (BF colors) is the preferred/first in
  // the list; the offset continues the sequence across runs. The real post —
  // text and any image — always renders in the lightbox embed regardless.
  const covers = config.socialCardCovers?.length ? config.socialCardCovers : DEFAULT_COVERS;
  let coverIndex = existingSocialTileCount();

  let changed = false;
  for (const post of newPosts) {
    const isoDate = post.timestamp ? post.timestamp.slice(0, 10) : new Date().toISOString().slice(0, 10);
    const tileId = `${platform}-${post.id}`;
    const tile = {
      id: tileId,
      type: "social",
      title: { es: "Nueva publicación", en: "New post" },
      description: { es: post.text.slice(0, 200), en: post.text.slice(0, 200) },
      tag: "social",
      cover: covers[coverIndex % covers.length],
      credit: "Bendito Fantasy",
      payload: {
        platform,
        postUrl: post.postUrl,
        handle: "@benditofantasy",
        // Bluesky's embed widget keys off the at:// URI + CID, not the web link.
        ...(post.atUri ? { atUri: post.atUri, cid: post.cid } : {}),
        text: { es: post.text, en: post.text },
      },
    };
    if (upsertSocialTile(tile, isoDate, targetRowFile(post, config, currentGw))) {
      changed = true;
      coverIndex += 1; // advance the rotation only when a tile was actually added
    }
  }
  return { changed, newest };
}

async function main() {
  const config = loadConfig();
  const synced = existingPostUrls();
  const state = loadState();
  let watermark = state.lastSyncedAt || "";

  const currentGw = await currentGameweek();
  let anyChanged = false;
  for (const platform of ["bluesky", "threads", "instagram"]) {
    const { changed, newest } = await syncPlatform(platform, config, synced, watermark, currentGw);
    anyChanged = anyChanged || changed;
    if (newest && newest > watermark) watermark = newest;
  }

  saveState({ lastSyncedAt: watermark });

  if (!anyChanged) {
    log("Everything found was already synced.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
