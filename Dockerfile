FROM node:22.23.4-bookworm-slim AS frontend
WORKDIR /web
RUN corepack enable && corepack prepare pnpm@11.25.0 --activate
COPY web/package.json web/pnpm-lock.yaml web/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY web/ ./
RUN pnpm build

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY run.py .
COPY --from=frontend /web/dist ./web/dist
RUN mkdir -p /app/data
ENV PORT=3000
ENV HOST=0.0.0.0
EXPOSE 3000
# DATABASE_URL is read at runtime. Local SQLite is development-only and ephemeral here.
CMD ["python", "run.py"]
