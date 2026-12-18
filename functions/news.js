// Загрузка и разбор RSS/Atom. Перенос api/feeds.php, rss_lib.php и news.php из WeatherInformer.
const { XMLParser } = require("fast-xml-parser");
const { decode } = require("html-entities");

const TTL = 10 * 60 * 1000;
const G = "hl=uk&gl=UA&ceid=UA:uk";
const TOPICS = {
  g_world: "WORLD", g_top: null, g_ua: "NATION", g_biz: "BUSINESS", g_tech: "TECHNOLOGY",
  g_sci: "SCIENCE", g_health: "HEALTH", g_sport: "SPORTS", g_ent: "ENTERTAINMENT",
};
const MEDIA = [
  { name: "BBC Україна", url: "https://feeds.bbci.co.uk/ukrainian/rss.xml" },
  // Прямая лента (suspilne.media/rss/all.rss) с серверов Google не отвечает — берём сайт через Google News.
  {
    name: "Суспільне", label: "Суспільне", aggregator: true,
    url: `https://news.google.com/rss/search?q=${encodeURIComponent("site:suspilne.media -site:corp.suspilne.media when:1d")}&${G}`,
  },
  { name: "Українська правда", url: "https://www.pravda.com.ua/rss/view_news/" },
  { name: "Європейська правда", url: "https://www.eurointegration.com.ua/rss/" },
  { name: "DW", url: "https://rss.dw.com/xml/rss-ukr-all" },
  { name: "Укрінформ", url: "https://www.ukrinform.ua/rss/block-lastnews" },
];

// Белый список: функция читает только эти адреса (не открытый прокси).
const FEEDS = { m_all: MEDIA };
for (const [id, t] of Object.entries(TOPICS)) {
  const url = t === null ? `https://news.google.com/rss?${G}` : `https://news.google.com/rss/headlines/section/topic/${t}?${G}`;
  FEEDS[id] = [{ name: "Google News", url, aggregator: true }];
}
MEDIA.forEach((s, i) => { FEEDS["m_" + i] = [s]; });

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", parseTagValue: false, processEntities: true, htmlEntities: true });
const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const text = (v) => {
  const x = list(v)[0];
  return String((x && typeof x === "object" ? x["#text"] : x) ?? "").trim();
};
const attr = (v, name) => String((v && typeof v === "object" && v["@" + name]) || "");

function toHttps(u) {
  if (!u) return null;
  if (u.startsWith("https://")) return u;
  if (u.startsWith("http://")) return "https://" + u.slice(7);
  if (u.startsWith("//")) return "https:" + u;
  return null;
}
function plain(html, title) {
  const t = decode(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
  const chars = [...t];
  return chars.length <= 20 || t.startsWith(title) ? null : chars.slice(0, 300).join("");
}
function parseDate(s) {
  const ts = Date.parse(s.replace(/^[A-Za-z]{3},\s*/, ""));
  return Number.isNaN(ts) ? null : ts;
}

function findImage(it, html) {
  const media = list(it["media:content"]).find((m) => {
    const type = attr(m, "type"), medium = attr(m, "medium");
    return attr(m, "url") && (type.startsWith("image") || medium === "image" || (!type && !medium));
  });
  if (media) return attr(media, "url");
  const enc = list(it.enclosure)[0];
  if (attr(enc, "type").startsWith("image")) return attr(enc, "url");
  const group = list(it["media:group"])[0] || {};
  for (const v of [it["media:thumbnail"], group["media:content"], group["media:thumbnail"]]) {
    const url = attr(list(v)[0], "url");
    if (url) return url;
  }
  const m = /<img[^>]+src\s*=\s*["']([^"']+)["']/i.exec(html);
  return m ? decode(m[1]) : null;
}

/** Разбор RSS 2.0 / RDF / Atom в массив новостей. */
function parseFeed(xml, source) {
  const doc = parser.parse(xml);
  const entries = doc.rss?.channel?.item ?? doc["rdf:RDF"]?.item ?? doc.feed?.entry;
  const agg = !!source.aggregator;
  const out = [];
  for (const it of list(entries)) {
    let title = text(it.title);
    const alt = list(it.link).find((l) => ["", "alternate"].includes(attr(l, "rel")) && attr(l, "href"));
    const link = text(it.link) || attr(alt, "href");
    // Ссылка попадает в href на странице: пропускаем только http(s).
    if (!title || !/^https?:\/\//i.test(link)) continue;

    const itemSource = text(it.source) || null;
    if (itemSource && title.endsWith(" - " + itemSource)) title = title.slice(0, -(" - " + itemSource).length).trim();
    title = decode(title);
    const encoded = text(it["content:encoded"]);
    const html = text(it.description) || text(it.summary) || encoded;
    out.push({
      title, link,
      source: source.label ?? itemSource ?? (agg ? null : source.name),
      publishedAt: parseDate(text(it.pubDate) || text(it.published) || text(it.updated) || text(it["dc:date"])),
      imageUrl: agg ? null : toHttps(findImage(it, html + encoded)),
      summary: agg ? null : plain(html, title),
    });
  }
  return out;
}

function mergeItems(lists, max = 150) {
  const byLink = new Map();
  for (const i of lists.flat()) if (!byLink.has(i.link)) byLink.set(i.link, i);
  return [...byLink.values()].sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0)).slice(0, max);
}

/** Кодировка: из заголовка ответа или из XML-декларации (часть лент — windows-1251). */
function decodeBody(buf, contentType) {
  const head = buf.subarray(0, 200).toString("latin1");
  const enc = /charset=["']?([\w-]+)/i.exec(contentType || "")?.[1] || /encoding=["']([\w-]+)/i.exec(head)?.[1] || "utf-8";
  try { return new TextDecoder(enc).decode(buf); } catch { return buf.toString("utf8"); }
}

async function fetchSource(source) {
  const r = await fetch(source.url, {
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "Mozilla/5.0 (compatible; WeatherInformer/1.0)" },
  });
  if (!r.ok) throw new Error("HTTP " + r.status);
  const items = parseFeed(decodeBody(Buffer.from(await r.arrayBuffer()), r.headers.get("content-type")), source);
  if (!items.length) throw new Error("no items");
  return items;
}

const cache = new Map(); // id → данные; живёт, пока жив экземпляр функции
async function loadFeed(id, ttl = TTL) {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.updatedAt < ttl) return { data: hit };
  const sources = FEEDS[id];
  const results = await Promise.allSettled(sources.map(fetchSource));
  const failed = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") return;
    failed.push(sources[i].name);
    console.warn(`feed ${sources[i].name}:`, r.reason?.cause?.code || r.reason?.message);
  });
  if (failed.length === sources.length) {
    return hit ? { data: hit, stale: true } : { data: { error: "feeds unavailable", failed } };
  }
  const data = { items: mergeItems(results.filter((r) => r.value).map((r) => r.value)), updatedAt: Date.now(), failed };
  cache.set(id, data);
  return { data };
}

module.exports = { FEEDS, loadFeed, parseFeed, mergeItems, decodeBody };
