// GET /WeatherInformer/api/news.php?feed=<id>  →  {"items":[...], "updatedAt": ms, "failed": [names]}
// Адрес с .php сохранён, чтобы код приложения совпадал с PHP-версией из репозитория WeatherInformer.
const { onRequest } = require("firebase-functions/v2/https");
const { loadFeed, FEEDS } = require("./news");

exports.weatherNews = onRequest(
  { region: "europe-west1", invoker: "public", maxInstances: 3, memory: "256MiB", timeoutSeconds: 30 },
  async (req, res) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "no-store");
    if (req.method !== "GET" && req.method !== "HEAD") return res.status(405).json({ error: "method not allowed" });
    const id = req.query.feed === undefined ? "g_world" : req.query.feed;
    if (typeof id !== "string" || !Object.hasOwn(FEEDS, id)) return res.status(400).json({ error: "unknown feed" });

    const { data, stale } = await loadFeed(id, req.query.fresh === undefined ? undefined : 60 * 1000); // кнопка «Оновити»: данные не старше минуты
    if (data.error) return res.status(502).json(data);
    if (!stale) res.set("Cache-Control", "public, max-age=300");
    res.json(data);
  }
);
