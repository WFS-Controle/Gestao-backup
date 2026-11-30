import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { handleNfDownload, handleRpcRequest } from './src/backend/core.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/rpc/:fn', async (req, res) => {
  try {
    const fnName = String(req.params.fn || '');
    const args = Array.isArray(req.body?.args) ? req.body.args : [];
    const authHeader = req.headers.authorization || '';
    const out = await handleRpcRequest({
      fnName,
      args,
      authHeader,
      env: process.env
    });
    if (out.error) {
      return res.status(out.status).json({ error: out.error });
    }
    return res.status(out.status).json({ result: out.result });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Erro interno.' });
  }
});

app.get('/api/nf/:fileId', async (req, res) => {
  try {
    const fileId = String(req.params.fileId || '');
    const queryToken = typeof req.query.token === 'string' ? req.query.token : '';
    const authHeader = req.headers.authorization || '';
    const out = await handleNfDownload({
      fileId,
      queryToken,
      authHeader,
      env: process.env
    });
    if (out.status !== 200) {
      return res.status(out.status).send(out.text);
    }
    res.setHeader('Content-Type', out.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${out.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(Buffer.from(out.bytes));
  } catch (err) {
    return res.status(500).send(err.message || 'Erro interno.');
  }
});

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`WFS Compras listening on http://${HOST}:${PORT}`);
});
