# Deployment

MIRAYA is a static site: HTML, CSS, ES modules, fonts and SVG. There is no build step and no backend.

## Local (verified)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/serve.ps1 -Port 4173
```

This binds to `localhost` only and serves GET/HEAD requests with a CSP header.

## "Production build"

None is needed. Deploy the repository folder as-is. Optional exclusions: `tests/`, `docs/`, `scripts/`.

## Static hosting (not verified, no public deployment exists)

- **Vercel / Netlify / GitHub Pages / any CDN:** publish the folder root. No framework preset or build command is needed. If your host lets you add headers, add `Content-Security-Policy: default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; worker-src 'self'`.
- **Railway / any container host:** use the Dockerfile below.

## Docker (example, untested: Docker was not available)

```dockerfile
FROM nginx:1.27-alpine
COPY . /usr/share/nginx/html
RUN rm -rf /usr/share/nginx/html/tests /usr/share/nginx/html/docs /usr/share/nginx/html/scripts
EXPOSE 80
```

Then:

```powershell
docker build -t miraya-ai .
```

```powershell
docker run -p 8080:80 miraya-ai
```

## Environment

No environment variables or secrets are required (see `.env.example`).

The static instructions above describe Phase I. For the persistent simulation backend, see [experiment-service.md](experiment-service.md).
