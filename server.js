// ASHA Awaaz - tiny dependency-free Node server.
// Serves the static front end and a small in-memory records API.

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_BODY = 20000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
};

let nextId = 1;
const now = Date.now();
const mins = (n) => new Date(now - n * 60000).toISOString();
let records = [
  { id: nextId++, name: "Anitha", month: 7, sys: 146, dia: 94, symptoms: ["headache"], risk: "red", lang: "te", transcript: "demo", time: mins(35) },
  { id: nextId++, name: "Sunitha", month: 6, sys: 132, dia: 86, symptoms: ["swelling"], risk: "amber", lang: "te", transcript: "demo", time: mins(80) },
  { id: nextId++, name: "Meena", month: 5, sys: 118, dia: 76, symptoms: [], risk: "green", lang: "hi", transcript: "demo", time: mins(130) },
  { id: nextId++, name: "Rekha", month: 8, sys: 124, dia: 80, symptoms: [], risk: "green", lang: "en", transcript: "demo", time: mins(190) },
];

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));
}

function cleanRecord(raw) {
  const risk = ["red", "amber", "green"].includes(raw.risk) ? raw.risk : "green";
  return {
    id: nextId++,
    name: String(raw.name || "Unknown").slice(0, 40),
    month: Number(raw.month) || null,
    sys: Number(raw.sys) || null,
    dia: Number(raw.dia) || null,
    symptoms: Array.isArray(raw.symptoms) ? raw.symptoms.slice(0, 10) : [],
    risk: risk,
    lang: String(raw.lang || "en").slice(0, 5),
    transcript: String(raw.transcript || "").slice(0, 500),
    time: new Date().toISOString(),
  };
}

function handleApi(req, res) {
  if (req.url === "/api/health") {
    return sendJson(res, 200, { ok: true });
  }
  if (req.url === "/api/records" && req.method === "GET") {
    return sendJson(res, 200, records);
  }
  if (req.url === "/api/records" && req.method === "DELETE") {
    records = [];
    return sendJson(res, 200, { ok: true });
  }
  if (req.url === "/api/records" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > MAX_BODY) req.destroy();
    });
    req.on("end", () => {
      try {
        const record = cleanRecord(JSON.parse(body));
        records.unshift(record);
        sendJson(res, 201, record);
      } catch (err) {
        sendJson(res, 400, { error: "Bad JSON" });
      }
    });
    return;
  }
  sendJson(res, 404, { error: "Not found" });
}

function serveStatic(req, res) {
  const urlPath = req.url.split("?")[0];
  const safePath = path.normalize(urlPath).replace(/^(\.\.[\/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, urlPath === "/" ? "index.html" : safePath);

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.statusCode = 404;
      return res.end("Not found");
    }
    res.setHeader("Content-Type", MIME[path.extname(filePath)] || "text/plain");
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith("/api/")) return handleApi(req, res);
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log("ASHA Awaaz running on http://localhost:" + PORT);
});
