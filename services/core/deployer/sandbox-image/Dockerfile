# One sandbox: a Docker engine of its own, and the tools a recipe may expect. The Docker client, buildx and compose
# come with the base image.
FROM docker:29.10.1-dind

RUN apk add --no-cache \
    bash \
    coreutils \
    curl \
    findutils \
    gawk \
    git \
    grep \
    jq \
    openssh-client \
    openssl \
    sed \
    tar \
    tzdata \
 && ln -sf /usr/share/zoneinfo/UTC /etc/localtime \
 && echo UTC > /etc/timezone

# With no host argument, the image's entrypoint would also open the engine on the network, to anyone who reaches it.
CMD ["dockerd", "--host=unix:///var/run/docker.sock"]
