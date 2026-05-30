FROM node:22-alpine

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY src ./src

ENV TZ=Europe/Paris
RUN apk add --no-cache tzdata

VOLUME ["/app/auth"]

CMD ["node", "src/index.js"]
