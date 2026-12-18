const test = require("node:test");
const assert = require("node:assert/strict");
const { parseFeed, mergeItems, decodeBody } = require("./news");

test("Google News: источник срезается с конца заголовка", () => {
  const [i] = parseFeed(
    `<rss><channel><item><title>Подія &amp; факт - Медіа</title><link>https://a.ua/1</link>
     <pubDate>Fri, 18 Dec 2026 08:00:00 GMT</pubDate><source url="https://a.ua">Медіа</source></item></channel></rss>`,
    { name: "Google News", aggregator: true });
  assert.deepEqual(i, { title: "Подія & факт", link: "https://a.ua/1", source: "Медіа", publishedAt: Date.UTC(2026, 11, 18, 8), imageUrl: null, summary: null });
});

test("медиа через Google News: подпись берётся из label", () => {
  const [i] = parseFeed(
    `<rss><channel><item><title>Подія - Суспільне | Новини</title><link>https://news.google.com/1</link><source url="https://suspilne.media">Суспільне | Новини</source></item></channel></rss>`,
    { name: "Суспільне", label: "Суспільне", aggregator: true });
  assert.equal(i.title, "Подія");
  assert.equal(i.source, "Суспільне");
});

test("медиа-лента: картинка, описание из CDATA", () => {
  const [i] = parseFeed(
    `<rss><channel><item><title>Т</title><link>https://a.ua/2</link>
     <description><![CDATA[<p>Досить довгий опис новини тут</p>]]></description>
     <enclosure url="http://a.ua/i.jpg" type="image/jpeg"/></item></channel></rss>`, { name: "М" });
  assert.equal(i.imageUrl, "https://a.ua/i.jpg");
  assert.equal(i.summary, "Досить довгий опис новини тут");
  assert.equal(i.source, "М");
  assert.equal(i.publishedAt, null);
});

test("Atom и небезопасные ссылки", () => {
  const items = parseFeed(
    `<feed><entry><title>A</title><link rel="self" href="https://a.ua/s"/><link rel="alternate" href="https://a.ua/3"/></entry>
     <entry><title>B</title><link href="javascript:alert(1)"/></entry></feed>`, { name: "М" });
  assert.deepEqual(items.map((i) => i.link), ["https://a.ua/3"]);
});

test("дубли убираются, новые сверху; windows-1251 читается", () => {
  const a = { link: "1", publishedAt: 1 }, b = { link: "2", publishedAt: 2 };
  assert.deepEqual(mergeItems([[a, b], [a]]), [b, a]);
  const buf = Buffer.concat([Buffer.from('<?xml version="1.0" encoding="windows-1251"?>'), Buffer.from([0xcf, 0xf0])]);
  assert.match(decodeBody(buf, "text/xml"), /Пр$/);
});

test("fresh: короткий срок кэша заставляет перечитать ленту", async (t) => {
  let calls = 0, now = Date.now();
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async () => { calls++; return new Response("<rss><channel><item><title>Новина</title><link>https://example.com/1</link></item></channel></rss>"); });
  const { loadFeed } = require("./news");
  await loadFeed("m_5");
  now += 2 * 60 * 1000;
  await loadFeed("m_5");
  assert.equal(calls, 1);
  await loadFeed("m_5", 60 * 1000);
  assert.equal(calls, 2);
});
