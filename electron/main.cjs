const { app, BrowserWindow, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

app.setName('Bocas Gestiune NIR');

function startEmbeddedServer() {
  return new Promise((resolve) => {
    // Verifică dacă există deja server Vite pornit pe 127.0.0.1:3000
    const testReq = http.get('http://127.0.0.1:3000/api/excel', (res) => {
      resolve(3000);
    });

    testReq.on('error', () => {
      // Pornim serverul intern autonom (exclusiv pe loopback 127.0.0.1)
      const server = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1');

        if (url.pathname === '/api/excel') {
          // Protecție strictă Origin / Host — permite doar apeluri din loopback local
          const origin = req.headers.origin;
          if (origin && !/^http:\/\/127\.0\.0\.1(?::\d+)?$/.test(origin)) {
            res.writeHead(403);
            return res.end(JSON.stringify({ error: 'Origine neautorizată.' }));
          }

          // Caută Document de lucru.xlsx pe Desktop-ul utilizatorului (Windows sau Mac)
          let desktopPath = '';
          try {
            desktopPath = path.join(app.getPath('desktop'), 'Document de lucru.xlsx');
          } catch (e) {
            desktopPath = path.resolve(process.cwd(), 'Document de lucru.xlsx');
          }

          let filePath = fs.existsSync(desktopPath) ? desktopPath : path.resolve(process.cwd(), 'Document de lucru.xlsx');

          if (req.method === 'GET') {
            if (fs.existsSync(filePath)) {
              const data = fs.readFileSync(filePath);
              res.writeHead(200, {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': 'inline; filename="Document de lucru.xlsx"'
              });
              return res.end(data);
            } else {
              res.writeHead(404);
              return res.end(JSON.stringify({ error: 'Fișierul nu a fost găsit pe Desktop.' }));
            }
          } else if (req.method === 'POST') {
            const MAX_POST_BYTES = 50 * 1024 * 1024;
            let totalBytes = 0;
            let aborted = false;
            const chunks = [];
            req.on('data', (c) => {
              totalBytes += c.length;
              if (totalBytes > MAX_POST_BYTES) {
                aborted = true;
                res.writeHead(413);
                res.end(JSON.stringify({ error: 'Fișierul depășește limita de 50 MB.' }));
                req.destroy();
                return;
              }
              chunks.push(c);
            });
            req.on('end', () => {
              if (aborted) return;
              const buf = Buffer.concat(chunks);
              // Salvează direct pe Desktop
              fs.writeFileSync(filePath, buf);
              res.writeHead(200, { 'Content-Type': 'application/json' });
              return res.end(JSON.stringify({ success: true, savedDirectly: true, fileName: 'Document de lucru.xlsx' }));
            });
            return;
          }
        }

        // Servire fișiere din folderul dist/ cu protecție împotriva path traversal
        const distRoot = path.resolve(__dirname, '../dist');
        const relPath = url.pathname === '/' ? 'index.html' : url.pathname.replace(/^\/+/, '');
        const diskFile = path.resolve(distRoot, relPath);

        if (diskFile !== distRoot && !diskFile.startsWith(distRoot + path.sep)) {
          res.writeHead(403);
          return res.end();
        }

        if (fs.existsSync(diskFile) && !fs.statSync(diskFile).isDirectory()) {
          const ext = path.extname(diskFile);
          const mimeTypes = {
            '.html': 'text/html',
            '.js': 'application/javascript',
            '.css': 'text/css',
            '.png': 'image/png',
            '.ico': 'image/x-icon',
            '.svg': 'image/svg+xml',
            '.json': 'application/json'
          };
          res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
          return res.end(fs.readFileSync(diskFile));
        }

        res.writeHead(404);
        res.end();
      });

      server.listen(3000, '127.0.0.1', () => {
        resolve(3000);
      });

      server.on('error', () => {
        server.listen(0, '127.0.0.1', () => {
          resolve(server.address().port);
        });
      });
    });
  });
}

async function createWindow() {
  const port = await startEmbeddedServer();

  const iconPath = process.platform === 'win32'
    ? path.join(__dirname, '../public/icon.ico')
    : path.join(__dirname, '../public/app-icon.png');

  if (process.platform === 'darwin' && app.dock) {
    try {
      const image = nativeImage.createFromPath(iconPath);
      app.dock.setIcon(image);
    } catch (err) {
      console.error('Eroare setare iconiță dock:', err);
    }
  }

  const win = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Gestiune e-Factură & NIR - Bocas Project SRL',
    icon: iconPath,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    },
    autoHideMenuBar: true
  });

  // Blocare navigări externe și pop-up-uri nesigure
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(`http://127.0.0.1:${port}`)) {
      event.preventDefault();
    }
  });

  win.loadURL(`http://127.0.0.1:${port}`);
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

