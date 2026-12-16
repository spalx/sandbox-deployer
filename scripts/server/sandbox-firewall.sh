#!/usr/bin/env bash
# Sandbox networks are the bridges named sbx-*. A sandbox may answer the reverse proxy and reach the internet, but not
# the host, other containers' networks, or the cloud's metadata address. Safe to run again.
set -euo pipefail

BRIDGES='sbx-+'

rebuild_chain() {
  local tool="$1" chain="$2"
  "$tool" -w -N "$chain" 2>/dev/null || "$tool" -w -F "$chain"
}

jump_first() {
  local tool="$1" from="$2" chain="$3"
  "$tool" -w -D "$from" -i "$BRIDGES" -j "$chain" 2>/dev/null || true
  "$tool" -w -I "$from" 1 -i "$BRIDGES" -j "$chain"
}

for tool in iptables ip6tables; do
  rebuild_chain "$tool" SANDBOX-TO-HOST
  "$tool" -w -A SANDBOX-TO-HOST -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
  "$tool" -w -A SANDBOX-TO-HOST -j DROP
  jump_first "$tool" INPUT SANDBOX-TO-HOST
done

rebuild_chain iptables SANDBOX-FORWARD
iptables -w -A SANDBOX-FORWARD -m conntrack --ctstate ESTABLISHED,RELATED -j RETURN
for range in 169.254.0.0/16 10.0.0.0/8 172.16.0.0/12 192.168.0.0/16 100.64.0.0/10; do
  iptables -w -A SANDBOX-FORWARD -d "$range" -j DROP
done
iptables -w -A SANDBOX-FORWARD -j RETURN
iptables -w -N DOCKER-USER 2>/dev/null || true
jump_first iptables DOCKER-USER SANDBOX-FORWARD
