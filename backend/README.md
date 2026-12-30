# Salsa Reminder Backend

Fastify + TypeScript service for storing salsa move videos on disk with SQLite metadata.

## Local development

```sh
npm install
API_TOKEN=dev-token-change-me npm run dev
```

The server listens on `http://localhost:3000`. Videos and the SQLite database are written to `backend/data/` by default.

## Endpoints

All `/videos*` routes require `Authorization: Bearer <API_TOKEN>`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/healthz` | Public health check |
| POST | `/videos` | Multipart upload with a required `video` file field |
| GET | `/videos` | List videos, newest first |
| GET | `/videos/:id` | Get video metadata |
| GET | `/videos/:id/stream` | Stream the file, with HTTP range support |
| DELETE | `/videos/:id` | Delete metadata and file |

## Environment

See `.env.example`. `API_TOKEN` is required.

## Docker

From the repository root:

```sh
API_TOKEN=dev-token-change-me docker compose up --build backend
```
