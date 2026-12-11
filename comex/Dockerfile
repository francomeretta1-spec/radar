# Carga automática de comercio exterior (ARCA). Se construye desde la raíz del repo:
#   docker build -f comex/Dockerfile .
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends unzip ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY comex/package.json comex/package-lock.json ./
RUN npm ci --omit=dev
COPY comex/ ./
ENV COMEX_GUARDAR_ZIP=/data/zips
CMD ["node", "cargar.mjs", "--continuo"]
