FROM node:24-bookworm-slim AS node
FROM python:3.12-slim-bookworm
COPY --from=node /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY services/api/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home --uid 10001 miraya && mkdir /state && chown miraya /state
COPY services /app/services
COPY src /app/src
COPY data /app/data
COPY index.html /app/index.html
COPY assets /app/assets
COPY lab /app/lab
COPY demo /app/demo
USER miraya
ENV MIRAYA_DB=/state/experiments.db
VOLUME ["/state"]
EXPOSE 8000
HEALTHCHECK CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3)"
CMD ["python","-m","uvicorn","services.api.app:app","--host","0.0.0.0","--port","8000","--workers","1"]


