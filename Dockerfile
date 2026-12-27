FROM node:24-bookworm-slim AS bundle
WORKDIR /build
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/ .
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 DATA_DIR=/tmp/sentinel
WORKDIR /app
COPY backend/lock.txt backend/
RUN pip install --no-cache-dir -r backend/lock.txt && useradd -r -u 10001 sentinel
COPY backend/ backend/
COPY ops/provision.py ops/provision.py
COPY --from=bundle /build/dist web/dist
USER sentinel
EXPOSE 8000
CMD ["python","-m","uvicorn","backend.main:app","--host","0.0.0.0","--port","8000","--no-access-log","--proxy-headers","--forwarded-allow-ips=*"]
