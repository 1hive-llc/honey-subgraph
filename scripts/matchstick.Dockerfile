# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends libpq5 && rm -rf /var/lib/apt/lists/*
ADD --checksum=sha256:e11131536716f2a6daaa242beb7c3f89784017ba2a73128fcf80027296e80c85 https://github.com/LimeChain/matchstick/releases/download/0.6.0/binary-linux-22 /usr/local/bin/matchstick
RUN chmod +x /usr/local/bin/matchstick
WORKDIR /matchstick
ENTRYPOINT ["/usr/local/bin/matchstick"]
