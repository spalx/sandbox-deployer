#!/usr/bin/env bash
# Starts a throwaway sandbox container on the server and checks what it can reach. Run as root after prepare.sh.
set -euo pipefail

image="${SANDBOX_TEST_IMAGE:-docker:29-dind}"
cleanup() {
  docker rm -f sbx-isolate1 isolation-neighbour >/dev/null 2>&1 || true
  docker network rm sbx-isolate1 isolation-neighbour >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

docker network create -o com.docker.network.bridge.name=sbx-isolate1 sbx-isolate1 >/dev/null
docker network create isolation-neighbour >/dev/null
docker run -d --name isolation-neighbour --network isolation-neighbour nginx:1.31.8 >/dev/null
docker network connect sbx-isolate1 isolation-neighbour
docker run -d --name sbx-isolate1 --runtime=sysbox-runc --network sbx-isolate1 "$image" >/dev/null
for _ in $(seq 1 60); do docker exec sbx-isolate1 docker info >/dev/null 2>&1 && break; sleep 1; done

failures=0
verdict() {
  if [[ "$2" == "$3" ]]; then echo "ok   $1: $3"; else echo "FAIL $1: $3"; failures=$((failures + 1)); fi
}
from_sandbox() {
  if docker exec sbx-isolate1 sh -c "nc -z -w 4 $1 $2" >/dev/null 2>&1; then echo reached; else echo blocked; fi
}
gateway="$(docker network inspect sbx-isolate1 -f '{{(index .IPAM.Config 0).Gateway}}')"
neighbour="$(docker inspect isolation-neighbour -f '{{(index .NetworkSettings.Networks "isolation-neighbour").IPAddress}}')"
sandbox="$(docker inspect sbx-isolate1 -f '{{(index .NetworkSettings.Networks "sbx-isolate1").IPAddress}}')"

verdict "host SSH by the network's gateway" blocked "$(from_sandbox "$gateway" 22)"
verdict "host SSH by the public address" blocked "$(from_sandbox "$(hostname -I | cut -d' ' -f1)" 22)"
verdict "metadata address" blocked "$(from_sandbox 169.254.169.254 80)"
verdict "another network's container" blocked "$(from_sandbox "$neighbour" 80)"
verdict "internet" reached "$(from_sandbox github.com 443)"
docker exec -d sbx-isolate1 docker run --rm -p 80:80 nginx:1.31.8-alpine
answer=blocked
for _ in $(seq 1 45); do
  docker exec isolation-neighbour curl -s -m 3 -o /dev/null "http://$sandbox" && { answer=reached; break; }
  sleep 2
done
verdict "a container on its network reaches the sandbox" reached "$answer"
root="$(awk 'NR==1{print $2}' "/proc/$(docker inspect -f '{{.State.Pid}}' sbx-isolate1)/uid_map")"
verdict "root inside is root on the host" no "$([[ "$root" == 0 ]] && echo yes || echo no)"
exit "$((failures > 0))"
