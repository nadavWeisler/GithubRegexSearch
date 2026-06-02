import express from 'express';
import { WebSocketServer } from 'ws';
import { createServer } from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { searchPublicRepos, searchSpecificRepos } from './search.js';
import { resetOctokit } from './providers/github.js';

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

function getProviderState() {
  const ghToken = process.env.GITHUB_TOKEN || '';
  const glToken = process.env.GITLAB_TOKEN || '';
  const bbUser = process.env.BITBUCKET_USERNAME || '';
  const bbPass = process.env.BITBUCKET_APP_PASSWORD || '';

  return {
    github: { hasToken: ghToken.length > 10 && !ghToken.startsWith('your_') },
    gitlab: { hasToken: glToken.length > 10 },
    bitbucket: { hasToken: bbUser.length > 0 && bbPass.length > 10 }
  };
}

app.get('/api/config', (req, res) => {
  res.json({ hasToken: getProviderState().github.hasToken });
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
    writeEnvValue(envPath, 'PORT', '3334');
  }

  return res.json({ ok: true });
});

app.get('/api/providers', (req, res) => {
  res.json(getProviderState());
});

app.post('/api/providers', (req, res) => {
  const { provider, token, username, password } = req.body || {};
  const envPath = path.join(__dirname, '.env');

  if (provider === 'github' && token) {
    process.env.GITHUB_TOKEN = token.trim();
    resetOctokit(process.env.GITHUB_TOKEN);
    writeEnvValue(envPath, 'GITHUB_TOKEN', process.env.GITHUB_TOKEN);
  } else if (provider === 'gitlab' && token) {
    process.env.GITLAB_TOKEN = token.trim();
    writeEnvValue(envPath, 'GITLAB_TOKEN', process.env.GITLAB_TOKEN);
  } else if (provider === 'bitbucket' && username && password) {
    process.env.BITBUCKET_USERNAME = username.trim();
    process.env.BITBUCKET_APP_PASSWORD = password.trim();
    writeEnvValue(envPath, 'BITBUCKET_USERNAME', process.env.BITBUCKET_USERNAME);
    writeEnvValue(envPath, 'BITBUCKET_APP_PASSWORD', process.env.BITBUCKET_APP_PASSWORD);
  } else {
    return res.status(400).json({ error: 'Invalid provider or missing credentials' });
  }

  return res.json({ ok: true, providers: getProviderState() });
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
      providers = ['github'],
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
          {
            regex,
            flags,
            providers: Array.isArray(providers) && providers.length ? providers : ['github'],
            maxResults: Number(maxResults) || 30,
            historyDepth: Number(historyDepth) || 0
          },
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
    } catch (error) {
      send('progress', { message: `Error: ${error.message}`, error: true, done: true });
    }

    send('done', {});
  });
});

const PORT = process.env.PORT || 3334;
server.listen(PORT, () => {
  console.log(`GithubRegexSearch server running on :${PORT}`);
});
