FROM node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates ffmpeg libheif-examples poppler-utils ripgrep tini unzip \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g @anthropic-ai/claude-code@2.1.319 && npm cache clean --force \
 && claude --version
ENV DISABLE_AUTOUPDATER=1 CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1 CLAUDE_CONFIG_DIR=/data/claude SQUADRA_DIR=/squadra SQUADRA_DATA=/data PORT=8080
WORKDIR /app
COPY server.mjs guard.mjs guard.test.mjs llm.mjs llm.test.mjs breve.mjs breve.test.mjs ./
COPY public ./public
RUN node --test guard.test.mjs llm.test.mjs breve.test.mjs && mkdir -p /data /squadra && chown node:node /data /squadra
USER node
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=15s CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
ENTRYPOINT ["tini", "--"]
CMD ["node", "server.mjs"]
