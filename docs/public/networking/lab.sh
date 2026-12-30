# Small helpers for the Networking book. Every "machine" here is a Linux network namespace:
# it has its own network card, its own addresses and its own routes, just like a real computer.

# on <machine> <command>: run a command on that machine
on() { ip netns exec "$@"; }

# spy <machine> <card> "<tcpdump options and filter>" <command>: run a command and show the packets that card saw
spy() {
  local machine=$1 card=$2 what=$3; shift 3
  sleep 0.3; : >/tmp/spy.err  # let earlier conversations finish
  ( ip netns exec "$machine" tcpdump -nt -l --immediate-mode -i "$card" $what >/tmp/spy.out 2>/tmp/spy.err & echo $! >/tmp/spy.pid )
  until grep -q "listening on" /tmp/spy.err || ! kill -0 "$(cat /tmp/spy.pid)" 2>/dev/null; do sleep 0.05; done
  "$@"
  sleep 0.4
  kill -INT "$(cat /tmp/spy.pid)" 2>/dev/null; sleep 0.1
  echo "--- $machine:$card ---"
  grep . /tmp/spy.out
}

# --- building blocks ---

_new() {
  local name
  for name in "$@"; do
    ip netns add "$name"
    on "$name" sysctl -qw net.ipv6.conf.all.disable_ipv6=1 net.ipv6.conf.default.disable_ipv6=1
    ip -n "$name" link set lo up
  done
}

# _wire <machine> <card> <mac> <machine> <card> <mac>: a cable between two cards
_wire() {
  ip link add "$2" netns "$1" address "$3" type veth peer name "$5" netns "$4" address "$6"
  # send real packets of real size, with real checksums, like a physical card does
  on "$1" ethtool -K "$2" tx off tso off gso off gro off >/dev/null 2>&1
  on "$4" ethtool -K "$5" tx off tso off gso off gro off >/dev/null 2>&1
  ip -n "$1" link set "$2" up; ip -n "$4" link set "$5" up
}

# _switch <name>, then _plug <switch> <machine> <card> <mac> <address/mask>
_switch() { _new "$1"; ip -n "$1" link add br0 type bridge mcast_snooping 0; ip -n "$1" link set br0 up; }
_plug() {
  _port=$((_port + 1))
  _wire "$2" "$3" "$4" "$1" "$2" "02:00:00:00:00:$(printf %02x $_port)"
  ip -n "$1" link set "$2" master br0
  [ -z "$5" ] || ip -n "$2" addr add "$5" dev "$3"
}

_dns() { local name; for name in "$@"; do mkdir -p "/etc/netns/$name"; echo "nameserver 198.51.100.53" >"/etc/netns/$name/resolv.conf"; done; }

_off() {
  local name pids
  for name in $(ip netns list | awk '{print $1}'); do
    pids=$(ip netns pids "$name"); [ -z "$pids" ] || kill $pids 2>/dev/null
    ip netns del "$name"
  done
  rm -rf /etc/netns; _port=0
}

_web() {
  mkdir -p /srv/shop /run/nginx
  echo '<h1>Rina Cafe</h1>' >/srv/shop/index.html
  echo '{"tea": 20, "coffee": 60, "cake": 45}' >/srv/shop/menu.json
  cat >/etc/lab/nginx.conf <<'CONF'
pid /run/nginx/shop.pid;
events {}
http {
  access_log /var/log/nginx/shop.log; error_log /var/log/nginx/shop-errors.log;
  types { text/html html; application/json json; }
  server {
    listen 80; listen 443 ssl;
    http2 on;
    server_name rinacafe.example www.rinacafe.example;
    ssl_certificate /etc/lab/web.crt; ssl_certificate_key /etc/lab/web.key;
    root /srv/shop;
  }
}
CONF
  on web nginx -c /etc/lab/nginx.conf
}

# --- the plans ---

_plan_two() {
  _new counter kitchen
  _wire counter eth0 02:00:00:00:01:10 kitchen eth0 02:00:00:00:01:11
  echo "counter and kitchen are joined by one cable. No addresses yet."
}

_plan_shop() {
  _switch sw
  _new counter kitchen laptop router isp web dns
  _plug sw counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug sw kitchen eth0 02:00:00:00:01:11 192.168.1.11/24
  _plug sw laptop eth0 02:00:00:00:01:12 192.168.1.12/24
  _plug sw router lan 02:00:00:00:01:01 192.168.1.1/24
  _wire router wan 02:00:00:00:02:10 isp shop 02:00:00:00:02:01
  _switch dc
  _plug dc isp dc 02:00:00:00:03:01 198.51.100.1/24
  _plug dc web eth0 02:00:00:00:03:80 198.51.100.80/24
  _plug dc dns eth0 02:00:00:00:03:53 198.51.100.53/24
  ip -n router addr add 203.0.113.10/24 dev wan
  ip -n isp addr add 203.0.113.1/24 dev shop
  local name
  for name in counter kitchen laptop; do ip -n "$name" route add default via 192.168.1.1; done
  for name in web dns; do ip -n "$name" route add default via 198.51.100.1; done
  ip -n router route add default via 203.0.113.1
  on router sysctl -qw net.ipv4.ip_forward=1; on isp sysctl -qw net.ipv4.ip_forward=1
  # the data centre is 10 milliseconds away, in each direction
  on isp tc qdisc add dev dc root netem delay 10ms; on isp tc qdisc add dev shop root netem delay 10ms
  on router nft -f - <<'NFT'
table ip nat {
  chain out {
    type nat hook postrouting priority srcnat
    oifname "wan" masquerade
  }
}
NFT
  _dns counter kitchen laptop router web isp
  on dns dnsmasq --no-resolv --no-hosts --log-facility=/var/log/dns.log --log-queries --pid-file=/run/dns.pid \
    --host-record=rinacafe.example,198.51.100.80 --cname=www.rinacafe.example,rinacafe.example --local=/example/ --local-ttl=300
  _web
  cat <<'MAP'
counter  192.168.1.10 \
kitchen  192.168.1.11  \
                        sw --- router --- isp --- web 198.51.100.80 (rinacafe.example)
laptop   192.168.1.12  /    192.168.1.1        \- dns 198.51.100.53
MAP
}

# Broken shops for the review of Part 1. Do not read on before you have solved them!
_plan_case1() { _plan_shop >/dev/null; ip -n laptop route replace default via 192.168.1.254; echo "Case 1. Laptop: the printer works, the internet does not."; }
_plan_case2() { _plan_shop >/dev/null; on web nginx -c /etc/lab/nginx.conf -s stop 2>/dev/null; sleep 0.3; echo "Case 2. Everybody: our own site is down, other things work."; }
_plan_case3() {
  _plan_shop >/dev/null
  ip -n counter addr flush dev eth0; ip -n counter addr add 192.168.1.10/29 dev eth0
  echo "Case 3. Counter: orders reach the kitchen, nothing else works."
}
_plan_case4() { _plan_shop >/dev/null; ip -n isp link set shop down; echo "Case 4. Everybody: no internet. Orders still reach the kitchen."; }
_plan_case5() { _plan_shop >/dev/null; echo "nameserver 192.168.1.1" >/etc/netns/kitchen/resolv.conf; echo "Case 5. Kitchen: no site opens. The laptop is fine."; }
_plan_case6() {
  _plan_shop >/dev/null
  ip -n laptop addr flush dev eth0; ip -n laptop addr add 192.168.1.10/24 dev eth0; ip -n laptop route add default via 192.168.1.1
  on laptop arping -q -c 1 -A -I eth0 192.168.1.10
  echo "Case 6. Counter: pages open, hang, open again, since the laptop came back from repair."
}

# lab <plan>: throw the old network away and build a new one. "lab off" only throws away.
lab() {
  _off
  [ "$1" = off ] && return
  if ! declare -F "_plan_$1" >/dev/null; then
    echo "plans: $(declare -F | sed -n 's/.*_plan_//p' | xargs)"; return 1
  fi
  "_plan_$1"
}
