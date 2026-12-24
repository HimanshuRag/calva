import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ico': 'image/x-icon',
};

const ALLOWED_DAV_METHODS = new Set([
  'GET',
  'HEAD',
  'OPTIONS',
  'PROPFIND',
  'PROPPATCH',
  'REPORT',
  'MKCALENDAR',
  'MKCOL',
  'PUT',
  'DELETE',
]);

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 5 * 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function handleProxy(req, res) {
  try {
    const raw = await readBody(req);
    const payload = JSON.parse(raw || '{}');
    const method = String(payload.method || 'GET').toUpperCase();
    const targetUrl = String(payload.targetUrl || '');
    const username = String(payload.username || '');
    const password = String(payload.password || '');

    if (!ALLOWED_DAV_METHODS.has(method)) {
      return sendJson(res, 400, { error: `Unsupported DAV method: ${method}` });
    }

    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch {
      return sendJson(res, 400, { error: 'Invalid targetUrl' });
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return sendJson(res, 400, { error: 'Only http and https protocols are allowed' });
    }

    const permitted=(process.env.DAV_ORIGINS || '').split(',').map(s=>s.trim()).filter(Boolean);
    if(parsed.username || parsed.password || (permitted.length && !permitted.includes(parsed.origin)))
      return sendJson(res,403,{error:'DAV origin not permitted'});
    const forwardHeaders = {};
    for(const [name,value] of Object.entries(payload.headers || {})){
      if(['content-type','depth','if-match','if-none-match'].includes(name.toLowerCase()))
        forwardHeaders[name]=value;
    }
    if (username || password) {
      const token = Buffer.from(`${username}:${password}`).toString('base64');
      forwardHeaders['Authorization'] = `Basic ${token}`;
    }

    const upstream = await fetch(parsed.toString(), {
      method,
      headers: forwardHeaders,
      redirect:'error',
      signal:AbortSignal.timeout(30000),
      body: payload.body && method !== 'GET' && method !== 'HEAD' ? payload.body : undefined,
    });

    const bodyText = await upstream.text();
    const headersObj = {};
    upstream.headers.forEach((v, k) => {
      headersObj[k.toLowerCase()] = v;
    });

    return sendJson(res, 200, {
      status: upstream.status,
      headers: headersObj,
      body: bodyText,
    });
  } catch (err) {
    return sendJson(res, 502, {
      error: err instanceof Error ? err.message : 'Upstream DAV request failed',
    });
  }
}

function serveStatic(req, res) {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  let relPath = decodeURIComponent(reqUrl.pathname);
  if (relPath === '/') relPath = '/index.html';

  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found. Run `npm run build` first.');
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': contentType });
  fs.createReadStream(filePath).pipe(res);
}

export function createServer() {
  return http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (req.method === 'GET' && urlPath === '/api/health') {
      return sendJson(res, 200, { status: 'ok', service: 'calva', version: '1.0.0' });
    }

    if (req.method === 'POST' && urlPath === '/api/proxy') {
      return handleProxy(req, res);
    }

    return serveStatic(req, res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createServer();
  server.listen(PORT, HOST, () => {
    console.log(`Calva server listening on http://${HOST}:${PORT}`);
  });
}
