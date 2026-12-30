# apps/web 전용 이미지. 저장소 루트에서 빌드한다: docker build -t omisys-web .
FROM node:22-bookworm-slim AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1

# 의존성은 매니페스트가 바뀔 때만 다시 받는다. npm ci 는 모든 워크스페이스의 package.json 을 요구한다.
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/api/package.json packages/api/
COPY packages/design-tokens/package.json packages/design-tokens/
COPY packages/domain/package.json packages/domain/
RUN npm ci --workspace @omi/web --include-workspace-root --no-audit --no-fund

COPY tsconfig.base.json ./
COPY packages packages
COPY apps/web apps/web
RUN npm run build --workspace @omi/web

FROM node:22-bookworm-slim
WORKDIR /app
# 백엔드는 시간대 없는 날짜를 Asia/Seoul 기준으로 보낸다.
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 TZ=Asia/Seoul

# 이미지 최적화와 조회 캐시를 .next/cache 에 쓰므로 실행 사용자가 소유해야 한다.
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static

USER node
EXPOSE 3000
# 백엔드 상태와 무관하게 이 서버가 응답하는지만 본다. 없는 정적 파일이라 게이트웨이를 부르지 않는다.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/_next/static/health').then(()=>process.exit(0),()=>process.exit(1))"]
CMD ["node", "apps/web/server.js"]
