import express from 'express';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { searchPublicRepos, searchSpecificRepos } from './search.js';
import { resetOctokit } from './github.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

app.use(cors());
app.use(express.json());

function writeEnvValue(envPath, key, value) {
  let envContent = '';
  try {
    envContent = fs.readFileSync(envPath, 'utf-8');
  } catch {
    envContent = '';
  }

  const nextLine = `${key}=${value}`;
  if (new RegExp(`^${key}=`, 'm').test(envContent)) {
    envContent = envContent.replace(new RegExp(`^${key}=.*$`, 'm'), nextLine);
  } else {
    envContent = `${envContent.trim()}${envContent.trim() ? '\n' : ''}${nextLine}\n`;
  }

  fs.writeFileSync(envPath, envContent);
}

app.get('/api/config', (req, res) => {
  const token = process.env.GITHUB_TOKEN || '';
  res.json({ hasToken: token.length > 10 && !token.startsWith('your_') });
});

app.post('/api/config', (req, res) => {
  const { token } = req.body || {};
  if (!token || typeof token !== 'string') {
    return res.status(400).json({ error: 'Token required' });
  }

  process.env.GITHUB_TOKEN = token.trim();
  resetOctokit(process.env.GITHUB_TOKEN);

  const envPath = path.join(__dirname, '.env');
  writeEnvValue(envPath, 'GITHUB_TOKEN', process.env.GITHUB_TOKEN);
  if (!process.env.PORT) {
    writeEnvValue(envPath, 'PORT', '3333');
  }

  return res.json({ ok: true });
});

wss.on('connection', (ws) => {
  let cancelled = false;

  ws.on('close', () => {
    cancelled = true;
  });

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.type !== 'search') return;

    const {
      mode,
      regex,
      flags = 'gm',
      repos = [],
      maxResults = 30,
      historyDepth = 0
    } = msg;

    const send = (type, data) => {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({ type, ...data }));
      }
    };

    const onResult = (result) => send('result', { result });
    const onProgress = ({ message, current, total, done, error }) => {
      send('progress', { message, current, total, done: !!done, error: !!error });
    };

    try {
      if (!regex) {
        send('progress', { message: 'Regex is required', error: true, done: true });
        send('done', {});
        return;
      }

      if (mode === 'public') {
        await searchPublicRepos(
          { regex, flags, maxResults: Number(maxResults) || 30, historyDepth: Number(historyDepth) || 0 },
          onResult,
          onProgress,
          () => cancelled || ws.readyState !== 1
        );
      } else {
        await searchSpecificRepos(
          {
            repos: Array.isArray(repos) ? repos : [],
            regex,
            flags,
            historyDepth: Number(historyDepth) || 0
          },
          onResult,
          onProgress,
          () => cancelled || ws.readyState !== 1
        );
      }
    } catch (e) {
      send('progress', { message: `Error: ${e.message}`, error: true, done: true });
    }

    send('done', {});
  });
});

const PORT = process.env.PORT || 3333;
server.listen(PORT, () => {
  console.log(`GithubRegexSearch server running on :${PORT}`);
});
