# Jody

Photographic gallery built with Angular.

## Development

```bash
npm start
```

## Build and tests

```bash
npm run build
npm test -- --watch=false
```

Build output is generated under `dist/` and is not committed. Wrangler's
Cloudflare deployment configuration is kept in `wrangler.jsonc`; its local
state is ignored by Git.
