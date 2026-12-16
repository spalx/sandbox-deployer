#!/usr/bin/env bash
# Prepares a clean Ubuntu server: Docker, Sysbox and the sandbox firewall. Run as root from a checkout. Safe to run again.
set -euo pipefail

SYSBOX_VERSION=0.7.2
SYSBOX_SHA256_AMD64=50cde0e1124c2f028792ca66ab6b3949730ec38768dca1ef93d669802275ddd9
SYSBOX_SHA256_ARM64=b565c1ae4fbd4df4892e771edf121e4308db5b4699402b45768d00cda52ea2e9

cd "$(dirname "${BASH_SOURCE[0]}")"
[[ "$(id -u)" == 0 ]] || { echo "Run it as root" >&2; exit 1; }
. /etc/os-release
[[ "$ID" == ubuntu ]] || { echo "Only Ubuntu is supported, not ${ID}" >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive
arch="$(dpkg --print-architecture)"

if ! command -v docker >/dev/null; then
  apt-get update -qq
  apt-get install -y -qq ca-certificates curl git jq rsync openssl >/dev/null
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  echo "deb [arch=${arch} signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    >/etc/apt/sources.list.d/docker.list
  apt-get update -qq
  apt-get install -y -qq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin >/dev/null
fi

if ! command -v sysbox-runc >/dev/null; then
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
  package="sysbox-ce_${SYSBOX_VERSION}.linux_${arch}.deb"
  checksum="SYSBOX_SHA256_${arch^^}"
  curl -fsSL -o "${work}/${package}" "https://github.com/nestybox/sysbox/releases/download/v${SYSBOX_VERSION}/${package}"
  echo "${!checksum}  ${work}/${package}" | sha256sum -c --quiet
  apt-get install -y -qq "${work}/${package}" >/dev/null
fi

# Newer Ubuntu releases confine fusermount3, which then refuses Sysbox's own mounts.
if [[ -f /etc/apparmor.d/fusermount3 ]]; then
  cat >/etc/apparmor.d/local/fusermount3 <<'CONF'
# Sysbox mounts its file system for each container here.
mount fstype=@{fuse_types} options=(nosuid,nodev) options in (ro,rw) -> /var/lib/sysboxfs/*/,
umount /var/lib/sysboxfs/*/,
CONF
  apparmor_parser -r /etc/apparmor.d/fusermount3
fi

[[ -f /etc/timezone ]] || timedatectl show -p Timezone --value >/etc/timezone

install -m 0755 sandbox-firewall.sh /usr/local/sbin/sandbox-firewall
cat >/etc/systemd/system/sandbox-firewall.service <<'CONF'
[Unit]
Description=Keeps sandboxes away from the host and private networks
After=docker.service
PartOf=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/sandbox-firewall

[Install]
WantedBy=docker.service multi-user.target
CONF
systemctl daemon-reload
systemctl enable --quiet sandbox-firewall
systemctl restart sandbox-firewall

echo "Ready: $(docker version --format 'Docker {{.Server.Version}}'), Sysbox ${SYSBOX_VERSION}, sandbox firewall $(systemctl is-active sandbox-firewall)"
