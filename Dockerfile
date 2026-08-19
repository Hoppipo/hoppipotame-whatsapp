FROM node:22-alpine

# Fuseau horaire (le cron du bot en dépend)
RUN apk add --no-cache tzdata
ENV TZ=Europe/Paris

WORKDIR /app

# Dépendances : on copie d'abord les manifests pour profiter du cache de layers
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY src ./src

# L'état d'auth WhatsApp (QR/session) est persisté hors de l'image
VOLUME ["/app/auth"]

# Node >= 22.18 exécute les .ts directement (strip-types). Aucune compilation :
# la vérification de types se fait via `npm run typecheck` (hors image, en CI).
CMD ["node", "src/index.ts"]
