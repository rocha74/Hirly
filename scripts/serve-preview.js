'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../dist-pilot');
const port = Number(process.env.HIRLY_PREVIEW_PORT || 8787);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error('HIRLY_PREVIEW_PORT_INVALID');
if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error('Gere a versão web primeiro: pnpm verify:pilot.');
  process.exit(1);
}
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};
const server = http.createServer((request, response) => {
  try {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405);
      response.end();
      return;
    }
    const pathname = decodeURIComponent(new URL(request.url, `http://127.0.0.1:${port}`).pathname);
    let file = path.resolve(root, `.${pathname}`);
    if (file !== root && !file.startsWith(root + path.sep)) {
      response.writeHead(403);
      response.end();
      return;
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      if (path.extname(pathname) && pathname !== '/') {
        response.writeHead(404);
        response.end();
        return;
      }
      file = path.join(root, 'index.html');
    }
    response.writeHead(200, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(file).pipe(response);
  } catch {
    response.writeHead(400);
    response.end();
  }
});
server.on('error', (error) => {
  console.error(
    error.code === 'EADDRINUSE'
      ? `A porta ${port} está ocupada. Defina HIRLY_PREVIEW_PORT com outra porta local.`
      : 'Não foi possível abrir a prévia local.',
  );
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () =>
  console.log(
    `Hirly local: http://127.0.0.1:${port}\nEscolha Explorar demonstração. Ctrl+C encerra o servidor.`,
  ),
);
