FROM alpine:3.24.4

RUN apk add --no-cache util-linux
RUN apk add --no-cache curl
RUN apk add --no-cache openssl

COPY register-kafka.sh /register-kafka.sh

ENTRYPOINT ["/bin/sh", "/register-kafka.sh"]
