# GithubRegexSearch

GithubRegexSearch is a full-stack web app for searching regex patterns across public GitHub repositories and, optionally, matching file history in past commits.

## Stack
- React + Vite frontend
- Node.js + Express backend
- WebSocket streaming with `ws`
- GitHub API via `@octokit/rest`

## Features
- Search public GitHub code results by regex
- Scan specific public repositories recursively
- Search current files and commit history
- Stream live results and progress updates over WebSocket
- Configure a GitHub personal access token from the UI
- Persist recent search settings in localStorage

## Setup
1. Create the server env file:
   ```bash
   cp .env.example server/.env
   ```
2. Add your GitHub personal access token to `server/.env`.
3. Install dependencies:
   ```bash
   npm run install:all
   ```
4. Start the app:
   ```bash
   npm run dev
   ```
5. Open `http://localhost:5173`.

## Environment
Use these variables in `server/.env`:

```env
GITHUB_TOKEN=your_github_personal_access_token_here
PORT=3333
```
