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

# timed: the same as spy, but every line starts with a clock (seconds since the first packet), our machines
# are called by their names, and the parts of the TCP options that we do not discuss are left out
timed() {
  local machine=$1 card=$2 what=$3; shift 3
  spy "$machine" "$card" "-tttt $what" "$@" | sed -E \
    -e 's/^ ?00:00:([0-9]{2}\.[0-9]{3})[0-9]{3} IP /\1  /' \
    -e 's/nop,nop,TS val [0-9]+ ecr [0-9]+,?//; s/TS val [0-9]+ ecr [0-9]+,//; s/, options \[\]//; s/\[nop,nop,sack/[sack/' \
    -e 's/192\.168\.1\.10\./counter./g; s/192\.168\.1\.11\./kitchen./g; s/192\.168\.1\.12\./laptop./g; s/198\.51\.100\.80\./web./g; s/203\.0\.113\.10\./router./g' \
    -e 's/198\.51\.100\.4\./root./g; s/198\.51\.100\.5\./tld./g; s/198\.51\.100\.6\./oldhost./g; s/198\.51\.100\.7\./newhost./g'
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
    pids=$(ip netns pids "$name"); [ -z "$pids" ] || { kill $pids; kill -CONT $pids; } 2>/dev/null
    ip netns del "$name"
  done
  pkill -9 -f /opt/routing/ 2>/dev/null; pkill -9 "keepalived|dnsmasq" 2>/dev/null
  rm -rf /etc/netns /run/dhcp.pid /var/run/frr/* /run/vrrp /etc/lab/r?.vrrp; _port=0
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

# _internet: everything beyond the shop's router: the provider (isp), the web server and the name server.
# "router" must exist already. Its outside card is "wan". (Or: _internet <machine> <card>, a machine without NAT)
_internet() {
  local door=${1:-router} card=${2:-wan}
  _new isp web dns
  _wire $door $card 02:00:00:00:02:10 isp shop 02:00:00:00:02:01
  _switch dc
  _plug dc isp dc 02:00:00:00:03:01 198.51.100.1/24
  _plug dc web eth0 02:00:00:00:03:80 198.51.100.80/24
  _plug dc dns eth0 02:00:00:00:03:53 198.51.100.53/24
  ip -n $door addr add 203.0.113.10/24 dev $card
  ip -n isp addr add 203.0.113.1/24 dev shop
  local name
  for name in web dns; do ip -n "$name" route add default via 198.51.100.1; done
  ip -n $door route add default via 203.0.113.1
  on $door sysctl -qw net.ipv4.ip_forward=1; on isp sysctl -qw net.ipv4.ip_forward=1
  # the data centre is 10 milliseconds away, in each direction
  on isp tc qdisc add dev dc root netem delay 10ms; on isp tc qdisc add dev shop root netem delay 10ms
  [ -n "$1" ] || on router nft -f - <<'NFT'
table ip nat {
  chain out {
    type nat hook postrouting priority srcnat
    oifname "wan" masquerade
  }
}
NFT
  _dns $door web isp
  on dns dnsmasq --no-resolv --no-hosts --log-facility=/var/log/dns.log --log-queries --pid-file=/run/dns.pid \
    --host-record=rinacafe.example,198.51.100.80 --cname=www.rinacafe.example,rinacafe.example --local=/example/ --local-ttl=300
  _web
}

# _gate <address> <machine>...: these machines leave through this router, and ask our name server
_gate() { local name door=$1; shift; for name in "$@"; do ip -n "$name" route add default via "$door"; done; _dns "$@"; }

_plan_shop() {
  _switch sw
  _new counter kitchen laptop router
  _plug sw counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug sw kitchen eth0 02:00:00:00:01:11 192.168.1.11/24
  _plug sw laptop eth0 02:00:00:00:01:12 192.168.1.12/24
  _plug sw router lan 02:00:00:00:01:01 192.168.1.1/24
  _internet
  _gate 192.168.1.1 counter kitchen laptop
  cat <<'MAP'
counter  192.168.1.10 \
kitchen  192.168.1.11  \
                        sw --- router --- isp --- web 198.51.100.80 (rinacafe.example)
laptop   192.168.1.12  /    192.168.1.1        \- dns 198.51.100.53
MAP
}

# --- Part 2 ---

# a printer that prints whatever anybody sends to port 9100, like many real ones do
_printer() { : >/tmp/printed; (ip netns exec printer nc -lk 9100 >>/tmp/printed 2>/dev/null &); }
# a camera with a web page on port 8080, and a log of who looked
_camera() {
  mkdir -p /srv/camera; echo "camera 1: the cash desk" >/srv/camera/index.html
  (ip netns exec camera python3 -u -m http.server 8080 --directory /srv/camera >/dev/null 2>/tmp/camera.log &)
}

# everybody in one room
_plan_flat() {
  _switch sw
  _new counter kitchen printer guest camera router
  _plug sw counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug sw kitchen eth0 02:00:00:00:01:11 192.168.1.11/24
  _plug sw printer eth0 02:00:00:00:01:20 192.168.1.20/24
  _plug sw guest eth0 02:00:00:00:01:50 192.168.1.50/24
  _plug sw camera eth0 02:00:00:00:01:90 192.168.1.90/24
  _plug sw router lan 02:00:00:00:01:01 192.168.1.1/24
  _internet
  _gate 192.168.1.1 counter kitchen printer guest camera
  _printer; _camera; sleep 0.5
  echo "one room, 192.168.1.0/24: counter .10, kitchen .11, printer .20, guest .50, camera .90, router .1"
}

# the same shop in four rooms of 64 addresses each
_plan_rooms() {
  _switch sw
  _new counter kitchen printer guest camera router
  _plug sw counter eth0 02:00:00:00:01:10 192.168.1.10/26
  _plug sw printer eth0 02:00:00:00:01:20 192.168.1.20/26
  _plug sw router office 02:00:00:00:01:01 192.168.1.1/26
  _wire kitchen eth0 02:00:00:00:01:11 router kitchen 02:00:00:00:01:02
  _wire guest eth0 02:00:00:00:01:50 router guest 02:00:00:00:01:03
  _wire camera eth0 02:00:00:00:01:90 router camera 02:00:00:00:01:04
  ip -n kitchen addr add 192.168.1.70/26 dev eth0; ip -n router addr add 192.168.1.65/26 dev kitchen
  ip -n guest addr add 192.168.1.130/26 dev eth0; ip -n router addr add 192.168.1.129/26 dev guest
  ip -n camera addr add 192.168.1.200/26 dev eth0; ip -n router addr add 192.168.1.193/26 dev camera
  _internet
  _gate 192.168.1.1 counter printer; _gate 192.168.1.65 kitchen; _gate 192.168.1.129 guest; _gate 192.168.1.193 camera
  _printer; _camera; sleep 0.5
  cat <<'MAP'
office   192.168.1.0/26     router .1     counter .10, printer .20
kitchen  192.168.1.64/26    router .65    kitchen .70
guest    192.168.1.128/26   router .129   guest .130
camera   192.168.1.192/26   router .193   camera .200
MAP
}

# head office and the Chattogram branch, whose 10.47.1.0/24 is cut into rooms of different sizes
_plan_branch() {
  _new counter router ctg guest karim kitchen camera
  _wire counter eth0 02:00:00:00:01:10 router lan 02:00:00:00:01:01
  ip -n counter addr add 10.47.0.10/24 dev eth0; ip -n router addr add 10.47.0.1/24 dev lan
  _wire router ctg 02:00:00:00:04:01 ctg hq 02:00:00:00:04:02
  ip -n router addr add 10.47.1.241/30 dev ctg; ip -n ctg addr add 10.47.1.242/30 dev hq
  _wire guest eth0 02:00:00:00:05:01 ctg guest 02:00:00:00:04:11
  ip -n guest addr add 10.47.1.10/25 dev eth0; ip -n ctg addr add 10.47.1.1/25 dev guest
  _wire karim eth0 02:00:00:00:05:02 ctg office 02:00:00:00:04:12
  ip -n karim addr add 10.47.1.130/26 dev eth0; ip -n ctg addr add 10.47.1.129/26 dev office
  _switch sw
  _plug sw kitchen eth0 02:00:00:00:05:03 10.47.1.200/27
  _plug sw ctg kitchen 02:00:00:00:04:13 10.47.1.193/27
  _wire camera eth0 02:00:00:00:05:04 ctg camera 02:00:00:00:04:14
  ip -n camera addr add 10.47.1.230/28 dev eth0; ip -n ctg addr add 10.47.1.225/28 dev camera
  _internet
  on ctg sysctl -qw net.ipv4.ip_forward=1
  ip -n router route add 10.47.1.0/24 via 10.47.1.242
  _gate 10.47.1.241 ctg; _gate 10.47.0.1 counter; _gate 10.47.1.1 guest; _gate 10.47.1.129 karim; _gate 10.47.1.193 kitchen; _gate 10.47.1.225 camera
  _camera; sleep 0.5
  cat <<'MAP'
head office  10.47.0.0/24     counter .10 --- router
link         10.47.1.240/30   router .241 --- ctg .242
Chattogram   10.47.1.0/25     guest .10
             10.47.1.128/26   karim .130
             10.47.1.192/27   kitchen .200
             10.47.1.224/28   camera .230
MAP
}

# the shop, but nobody has an address yet: the router hands them out
_plan_dhcp() {
  _switch sw
  _new counter kitchen laptop printer router
  _plug sw counter eth0 02:00:00:00:01:10
  _plug sw kitchen eth0 02:00:00:00:01:11
  _plug sw laptop eth0 02:00:00:00:01:12
  _plug sw printer eth0 02:00:00:00:01:20
  _plug sw router lan 02:00:00:00:01:01 192.168.1.1/24
  _internet
  local name
  for name in counter kitchen laptop printer; do mkdir -p "/etc/netns/$name"; echo "# nothing yet" >"/etc/netns/$name/resolv.conf"; done
  cat >/etc/lab/dhcp.conf <<'CONF'
port=0
interface=lan
dhcp-range=192.168.1.100,192.168.1.150,255.255.255.0,12h
dhcp-option=option:router,192.168.1.1
dhcp-option=option:dns-server,198.51.100.53
dhcp-sequential-ip
dhcp-authoritative
CONF
  dhcpd
  echo "counter, kitchen, laptop and printer have no address. The router keeps the book: /etc/lab/dhcp.conf"
}

# dhcpd: (re)start the address book of the router, with an empty list of leases
dhcpd() {
  [ ! -f /run/dhcp.pid ] || kill "$(cat /run/dhcp.pid)" 2>/dev/null; sleep 0.2
  rm -f /tmp/leases /var/log/dhcp.log; touch /tmp/leases
  on router dnsmasq --conf-file=/etc/lab/dhcp.conf --dhcp-leasefile=/tmp/leases --log-facility=/var/log/dhcp.log --pid-file=/run/dhcp.pid
}

# dhcp <machine>: that machine asks the room for an address, like a phone that has just joined
dhcp() { on "$1" udhcpc -i eth0 -n -q -t 2 -T 4 -s /etc/lab/dhcp-client.sh 2>&1 | grep -vE 'started|using|performing' | sed 's/^udhcpc: //'; }
cat >/etc/lab/dhcp-client.sh 2>/dev/null <<'CLIENT'
#!/bin/sh
# udhcpc calls this with the answer in variables
[ "$1" = bound ] || [ "$1" = renew ] || exit 0
ip addr flush dev "$interface"
ip addr add "$ip/$mask" dev "$interface"
[ -z "$router" ] || ip route replace default via "${router%% *}"
: >/etc/resolv.conf
for server in $dns; do echo "nameserver $server" >>/etc/resolv.conf; done
CLIENT
chmod +x /etc/lab/dhcp-client.sh 2>/dev/null

# the same shop, after somebody has plugged a second router into the switch
_plan_rogue() {
  _plan_dhcp >/dev/null
  _new box
  _plug sw box lan 02:00:00:00:09:01 192.168.0.1/24
  on box dnsmasq --port=0 --interface=lan --no-ping --dhcp-range=192.168.0.100,192.168.0.150,12h --dhcp-sequential-ip \
    --dhcp-option=option:dns-server,192.168.0.1 --dhcp-leasefile=/tmp/box-leases --log-facility=/var/log/box.log --pid-file=/run/box.pid
  echo "Monday morning. Something new is plugged into the switch."
}

# the shop with a camera, and Rina's home somewhere on the internet
_plan_camera() {
  _switch sw
  _new counter camera home router
  _plug sw counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug sw camera eth0 02:00:00:00:01:90 192.168.1.90/24
  _plug sw router lan 02:00:00:00:01:01 192.168.1.1/24
  _internet
  _wire isp home 02:00:00:00:06:01 home eth0 02:00:00:00:06:50
  ip -n isp addr add 192.0.2.1/24 dev home; ip -n home addr add 192.0.2.50/24 dev eth0
  _gate 192.168.1.1 counter camera; _gate 192.0.2.1 home
  _camera; sleep 0.5
  echo "camera 192.168.1.90:8080 --- router (outside: 203.0.113.10) --- isp --- home 192.0.2.50"
}

# the same, but the provider has no public address left for the shop
_plan_cgnat() {
  _plan_camera >/dev/null
  ip -n router addr flush dev wan; ip -n router addr add 100.64.0.10/24 dev wan
  ip -n isp addr add 100.64.0.1/24 dev shop; ip -n router route replace default via 100.64.0.1
  on isp nft -f - <<'NFT'
table ip nat {
  chain out {
    type nat hook postrouting priority srcnat
    ip saddr 100.64.0.0/10 oifname { "dc", "home" } masquerade
  }
}
table ip outside {
  chain in {
    type filter hook forward priority filter
    iifname { "dc", "home" } ip daddr 100.64.0.0/10 ct state new drop
  }
}
NFT
  echo "camera 192.168.1.90:8080 --- router (outside: 100.64.0.10) --- isp --- home 192.0.2.50"
}

# the shop with IPv4 and IPv6 side by side
_plan_six() {
  _plan_shop >/dev/null
  kill "$(cat /run/dns.pid)" 2>/dev/null; sleep 0.2
  local name
  for name in counter kitchen laptop router isp web dns; do on "$name" sysctl -qw net.ipv6.conf.all.disable_ipv6=0 net.ipv6.conf.default.disable_ipv6=0; done
  on router sysctl -qw net.ipv6.conf.all.forwarding=1; on isp sysctl -qw net.ipv6.conf.all.forwarding=1
  ip -n router addr add 2001:db8:1::1/64 dev lan nodad; ip -n router addr add 2001:db8:f::10/64 dev wan nodad
  ip -n isp addr add 2001:db8:f::1/64 dev shop nodad; ip -n isp addr add 2001:db8:80::1/64 dev dc nodad
  ip -n web addr add 2001:db8:80::80/64 dev eth0 nodad; ip -n dns addr add 2001:db8:80::53/64 dev eth0 nodad
  ip -n web -6 route add default via 2001:db8:80::1; ip -n dns -6 route add default via 2001:db8:80::1
  ip -n router -6 route add default via 2001:db8:f::1; ip -n isp -6 route add 2001:db8:1::/64 via 2001:db8:f::10
  sed -i 's/listen 80; listen 443 ssl;/listen 80; listen 443 ssl; listen [::]:80; listen [::]:443 ssl;/' /etc/lab/nginx.conf
  on web nginx -c /etc/lab/nginx.conf -s stop 2>/dev/null; sleep 0.3; on web nginx -c /etc/lab/nginx.conf
  printf '198.51.100.80 rinacafe.example\n2001:db8:80::80 rinacafe.example\n' >/etc/lab/names
  on dns dnsmasq --no-resolv --no-hosts --log-facility=/var/log/dns.log --log-queries --pid-file=/run/dns.pid \
    --addn-hosts=/etc/lab/names --local=/example/ --local-ttl=300
  # the router tells the room its prefix (router advertisement)
  on router dnsmasq --port=0 --interface=lan --enable-ra --dhcp-range=::,constructor:lan,ra-only --log-facility=/var/log/ra.log --pid-file=/run/ra.pid
  for name in counter kitchen laptop; do
    for _ in $(seq 60); do ip -n "$name" -6 addr show scope global -tentative | grep -q inet6 && break; sleep 0.1; done
  done
  echo "the shop, now with IPv6 too: 2001:db8:1::/64 inside, web 2001:db8:80::80"
}

# --- Part 3 ---

# the shop, and a website that also speaks HTTP/3 (QUIC, on UDP port 443)
_plan_quic() {
  _plan_shop
  # the laptop also has a mobile connection of its own. It is used when the shop's network (eth0) is gone.
  _wire isp mobile 02:00:00:00:06:01 laptop mobile 02:00:00:00:06:12
  ip -n isp addr add 192.0.2.1/24 dev mobile; ip -n laptop addr add 192.0.2.50/24 dev mobile
  ip -n laptop route add default via 192.0.2.1 metric 100
  echo "laptop   192.0.2.50, its mobile data --- isp"
  sed -i -e 's/listen 443 ssl;/listen 443 ssl; listen 443 quic reuseport;/' \
    -e "s/root .srv.shop;/&\n    add_header Alt-Svc 'h3=\":443\"; ma=86400';/" /etc/lab/nginx.conf
  on web nginx -c /etc/lab/nginx.conf -s stop 2>/dev/null; sleep 0.3; on web nginx -c /etc/lab/nginx.conf
}

# --- Part 4 ---

# _names: give the name server a new list of "address name" lines (from stdin)
_names() {
  kill "$(cat /run/dns.pid)" 2>/dev/null; sleep 0.2; cat >/etc/lab/names
  on dns dnsmasq --no-resolv --no-hosts --log-facility=/var/log/dns.log --log-queries --pid-file=/run/dns.pid \
    --addn-hosts=/etc/lab/names --local=/example/ --local-ttl=300
}

# the internet's real way of keeping names: a root server, a server for ".example", and the name servers of two
# hosting companies. The provider's name server (198.51.100.53) has no list of its own any more. It has to go and ask.
_plan_names() {
  _plan_shop >/dev/null
  kill "$(cat /run/dns.pid)" 2>/dev/null
  _new root tld oldhost newhost newweb
  local row name
  for row in root:4 tld:5 oldhost:6 newhost:7 newweb:90; do
    name=${row%:*}
    _plug dc $name eth0 "02:00:00:00:03:$(printf %02x ${row#*:})" 198.51.100.${row#*:}/24
    ip -n $name route add default via 198.51.100.1
    on $name tc qdisc add dev eth0 root netem delay 30ms
  done
  rm -rf /etc/names; mkdir -p /etc/names /srv/newshop
  cat >/etc/names/root.zone <<'ZONE'
$ORIGIN .
$TTL 86400
@                    SOA  a.root-servers.net. keeper.root-servers.net. 1 3600 900 604800 900
@                    NS   a.root-servers.net.
a.root-servers.net.  A    198.51.100.4
example.             NS   a.nic.example.
a.nic.example.       A    198.51.100.5
ZONE
  cat >/etc/names/tld.zone <<'ZONE'
$ORIGIN example.
$TTL 3600
@             SOA  a.nic keeper.nic 1 3600 900 604800 900
@             NS   a.nic
a.nic         A    198.51.100.5
ns1.oldhost   A    198.51.100.6
ns1.newhost   A    198.51.100.7
rinacafe      NS   ns1.oldhost
ZONE
  cat >/etc/names/oldhost.zone <<'ZONE'
$ORIGIN rinacafe.example.
$TTL 86400
@      SOA    ns1.oldhost.example. rina.rinacafe.example. 1 3600 900 604800 900
@      NS     ns1.oldhost.example.
@      A      198.51.100.80
www    CNAME  rinacafe.example.
@      MX     10 mail.rinacafe.example.
mail   A      198.51.100.80
@      TXT    "v=spf1 mx -all"
ZONE
  sed 's/oldhost/newhost/' /etc/names/oldhost.zone >/etc/names/newhost.zone
  for row in root:. tld:example oldhost:rinacafe.example newhost:rinacafe.example; do
    name=${row%%:*}
    cat >/etc/names/$name.conf <<CONF
server:
  username: ""
  chroot: ""
  server-count: 1
  hide-version: yes
  logfile: /var/log/$name.log
  pidfile: /run/$name.pid
  xfrdfile: ""
  zonelistfile: /run/$name.list
remote-control:
  control-enable: no
zone:
  name: ${row#*:}
  zonefile: /etc/names/$name.zone
CONF
    on $name nsd -c /etc/names/$name.conf 2>/dev/null
  done
  echo ". 86400 IN NS a.root-servers.net.
a.root-servers.net. 86400 IN A 198.51.100.4" >/etc/names/root.hints
  cat >/etc/names/resolver.conf <<'CONF'
server:
  interface: 198.51.100.53
  access-control: 0.0.0.0/0 allow
  do-ip6: no
  num-threads: 1
  username: ""
  chroot: ""
  pidfile: /run/dns.pid
  logfile: /var/log/dns.log
  module-config: "iterator"
  root-hints: /etc/names/root.hints
  qname-minimisation: no
  prefetch: no
remote-control:
  control-enable: yes
  control-interface: /run/resolver.ctl
  control-use-cert: no
CONF
  on dns unbound -c /etc/names/resolver.conf 2>/dev/null
  echo '<h1>Rina Cafe, new server</h1>' >/srv/newshop/index.html
  sed -e 's/shop/newshop/g' /etc/lab/nginx.conf >/etc/lab/newweb.conf
  on newweb nginx -c /etc/lab/newweb.conf
  sleep 0.5
  cat <<'MAP'
the shop as before, and in the data centre:
  dns      198.51.100.53   the provider's resolver. It knows nothing by heart, except where the root is
  root     198.51.100.4    knows who keeps .example
  tld      198.51.100.5    knows who keeps rinacafe.example
  oldhost  198.51.100.6    name server of the old hosting company
  newhost  198.51.100.7    name server of the new hosting company
  web      198.51.100.80   the old web server
  newweb   198.51.100.90   the new web server
MAP
}
# publish <root|tld|oldhost|newhost>: that name server reads its zone file again
publish() { local n; for n in "$@"; do nsd-checkzone "$(awk '$1 == "name:" {print $2}' "/etc/names/$n.conf")" "/etc/names/$n.zone" >/tmp/zone.err 2>&1 || grep -i error /tmp/zone.err; kill -HUP "$(cat "/run/$n.pid")"; done; sleep 0.5; }
# forget: the provider's resolver forgets everything it has learned
forget() { on dns unbound-control -c /etc/names/resolver.conf flush_zone . >/dev/null; }

# the shop with a second signature in the chain: root authority -> issuing authority -> website
_plan_certs() {
  _plan_shop >/dev/null
  mkdir -p /etc/certs; rm -f /etc/certs/*
  openssl req -newkey rsa:2048 -nodes -subj "/CN=Practice Issuing CA 1" -keyout /etc/certs/issuer.key -out /tmp/issuer.csr 2>/dev/null
  printf 'basicConstraints=critical,CA:TRUE\nkeyUsage=critical,keyCertSign,cRLSign' >/tmp/issuer.ext
  openssl x509 -req -in /tmp/issuer.csr -CA /etc/lab/ca.crt -CAkey /etc/lab/ca.key -days 1800 -extfile /tmp/issuer.ext -out /etc/certs/issuer.crt 2>/dev/null
  issue rinacafe.example,www.rinacafe.example -60 30
  cat /etc/certs/issuer.crt >>/etc/certs/site.crt
  sed -i -e 's#/etc/lab/web.crt#/etc/certs/site.crt#; s#/etc/lab/web.key#/etc/certs/site.key#' /etc/lab/nginx.conf
  on web nginx -c /etc/lab/nginx.conf -s stop 2>/dev/null; sleep 0.3; on web nginx -c /etc/lab/nginx.conf
  echo "the shop. Its certificate is /etc/certs/site.crt, signed by Practice Issuing CA 1, which is signed by Practice Lab CA."
}
# issue <name,name...> <starts, in days from now> <ends, in days from now>: the authority signs /etc/certs/site.crt
issue() {
  local first=${1%%,*}
  openssl req -newkey rsa:2048 -nodes -subj "/CN=$first" -keyout /etc/certs/site.key -out /tmp/site.csr 2>/dev/null
  echo "subjectAltName=DNS:${1//,/,DNS:}" >/tmp/site.ext
  openssl x509 -req -in /tmp/site.csr -CA /etc/certs/issuer.crt -CAkey /etc/certs/issuer.key -extfile /tmp/site.ext -out /etc/certs/site.crt \
    -not_before "$(date -u -d "$2 days" +%Y%m%d%H%M%SZ)" -not_after "$(date -u -d "$3 days" +%Y%m%d%H%M%SZ)" 2>/dev/null
}

# one address for several websites: "web" is empty, the programs behind it are ours to start
_plan_front() {
  _plan_shop >/dev/null
  on web nginx -c /etc/lab/nginx.conf -s stop 2>/dev/null
  printf '%s\n' "198.51.100.80 rinacafe.example" "198.51.100.80 www.rinacafe.example" "198.51.100.80 bookshop.example" | _names
  _new home
  _wire isp home 02:00:00:00:06:03 home eth0 02:00:00:00:06:50
  ip -n isp addr add 192.0.2.1/25 dev home; ip -n home addr add 192.0.2.50/25 dev eth0; _gate 192.0.2.1 home
  echo "the shop, and a customer at home (192.0.2.50). On web (198.51.100.80) nothing runs yet."
  echo "Two names point to it: rinacafe.example and bookshop.example"
}
# front <file>: (re)start nginx on web with this configuration. Without a file: read /etc/lab/front.conf again
front() {
  local nginx="nginx -e /var/log/nginx/shop-errors.log -c /etc/lab/front.conf"
  [ -z "$1" ] || cp "$1" /etc/lab/front.conf; on web $nginx -t -q || return
  if [ -f /run/nginx/front.pid ] && kill -0 "$(cat /run/nginx/front.pid)" 2>/dev/null; then on web $nginx -s reload 2>/dev/null; else on web $nginx; fi
  sleep 0.5
}

# three servers behind one
_plan_farm() {
  _plan_front >/dev/null
  _new app1 app2 app3
  local n
  for n in 1 2 3; do _plug dc app$n eth0 02:00:00:00:03:8$n 198.51.100.8$n/24; ip -n app$n route add default via 198.51.100.1; done
  echo "web (198.51.100.80) is the door. Behind it: app1 .81, app2 .82, app3 .83. Nothing runs on them yet."
}

# a far-away website, and a helper of a CDN close to the shop
_plan_cdn() {
  _plan_front >/dev/null
  _new edge
  _wire isp edge 02:00:00:00:06:01 edge eth0 02:00:00:00:06:10
  ip -n isp addr add 192.0.2.129/25 dev edge; ip -n edge addr add 192.0.2.200/25 dev eth0; ip -n edge route add default via 192.0.2.129
  on web tc qdisc add dev eth0 root netem delay 180ms
  printf '%s\n' "192.0.2.200 rinacafe.example" "198.51.100.80 origin.rinacafe.example" | _names; _dns edge
  echo "the website (origin.rinacafe.example, 198.51.100.80) is 200 ms away. A CDN's server, edge (192.0.2.200), is next door."
  echo "The name rinacafe.example now leads to edge."
}

# --- Part 5 ---

# _office <name>...: managed switches. They know VLANs (everything is in VLAN 1 at first) and STP (off at first).
_office() {
  local name
  for name in "$@"; do
    _new "$name"
    ip -n "$name" link add br0 type bridge mcast_snooping 0 vlan_filtering 1 forward_delay 400 hello_time 100 max_age 800
    ip -n "$name" link set dev br0 up
  done
}
# _join <switch> <switch> [speed]: a cable between two switches. The port is called by the name of the other end.
# These cables are slow on purpose: if a loop appears, it fills the cable and not your computer.
_join() {
  _port=$((_port + 2)); local a b
  a="02:00:00:00:00:$(printf %02x $((_port - 1)))" b="02:00:00:00:00:$(printf %02x $_port)"
  _wire "$1" "$2" "$a" "$2" "$1" "$b"
  on "$1" tc qdisc add dev "$2" root tbf rate "${3:-8mbit}" burst 8k limit 40k
  on "$2" tc qdisc add dev "$1" root tbf rate "${3:-8mbit}" burst 8k limit 40k
  ip -n "$1" link set dev "$2" master br0; ip -n "$2" link set dev "$1" master br0
}
# access <switch> <port> <vlan>: whoever sits behind this port lives in this VLAN and does not know it
access() {
  on "$1" sh -c "bridge vlan show dev $2 | grep -oE '[0-9]+( PVID| Egress|\$)' | grep -oE '[0-9]+' | while read v; do bridge vlan del dev $2 vid \$v; done" 2>/dev/null
  on "$1" bridge vlan add dev "$2" vid "$3" pvid untagged
}
# trunk <switch> <port> <vlan>...: these VLANs cross this cable, each frame with its number on it
trunk() {
  local machine=$1 port=$2 vlan; shift 2
  on "$machine" bridge vlan del dev "$port" vid 1 2>/dev/null
  for vlan in "$@"; do on "$machine" bridge vlan add dev "$port" vid "$vlan"; done
}
# doors <switch>...: what STP has decided about every port
doors() {
  local s
  for s in "$@"; do on "$s" bridge link | sed 's/@[^:]*//' | awk -v s="$s" '{sub(/:$/, "", $2); for (i = 1; i < NF; i++) if ($i == "state") printf "%-8s %-10s %s\n", s, $2, $(i + 1)}'; done
}
# settled <switch>...: wait until no port of these switches is listening or learning
settled() { sleep 1; until ! doors "$@" | grep -qE "listening|learning"; do sleep 0.2; done; }

# one big switch. The recorder of the cameras sits on it too, and says nothing unless it is asked.
_plan_recorder() {
  _switch sw
  _new counter laptop camera recorder
  _plug sw counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug sw laptop eth0 02:00:00:00:01:12 192.168.1.12/24
  _plug sw camera eth0 02:00:00:00:01:90 192.168.1.90/24
  _plug sw recorder eth0 02:00:00:00:01:95 192.168.1.95/24
  # an old 10 Mbps port for the laptop
  on sw tc qdisc add dev laptop root tbf rate 10mbit burst 4k limit 100k
  cat >/etc/lab/camera.py <<'CODE'
import socket
import time

film = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
while True:
    for _ in range(4):
        film.sendto(bytes(1200), ("192.168.1.95", 5000))
    time.sleep(0.0028)  # about 13 million bits a second
CODE
  (ip netns exec recorder python3 -c 'import socket
box = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); box.bind(("", 5000))
while True: box.recv(2000)' >/dev/null 2>&1 &)
  echo "one switch: counter .10, laptop .12, camera .90, recorder .95. The camera is still off (film on, film off)."
}
# film on|off: the camera sends its picture to the recorder
film() {
  if [ "$1" = off ]; then pkill -f /etc/lab/camera.py; sleep 0.2; return; fi
  # like many simple devices, this camera asks for a MAC address once and then keeps it for ever
  on camera ping -c 1 -W 1 192.168.1.95 >/dev/null
  ip -n camera neigh replace 192.168.1.95 lladdr 02:00:00:00:01:95 dev eth0 nud permanent
  (ip netns exec camera python3 /etc/lab/camera.py >/dev/null 2>&1 &)
}

# two floors, one switch on each, and one cable between them
_plan_floors() {
  _office ground upper
  _new counter camera guest manager visitor
  _plug ground counter eth0 02:00:00:00:01:10 192.168.10.10/24
  _plug ground camera eth0 02:00:00:00:01:90 192.168.40.90/24
  _plug ground guest eth0 02:00:00:00:01:50 192.168.30.50/24
  _plug upper manager eth0 02:00:00:00:01:20 192.168.10.20/24
  _plug upper visitor eth0 02:00:00:00:01:60 192.168.30.60/24
  _join ground upper
  _camera; sleep 0.5
  cat <<'MAP'
upper    manager 192.168.10.20    visitor 192.168.30.60
  |      (one cable)
ground   counter 192.168.10.10    guest 192.168.30.50    camera 192.168.40.90
MAP
}
_paint_floors() {
  access ground counter 10; access upper manager 10
  access ground guest 30; access upper visitor 30
  access ground camera 40
  trunk ground upper 10 30 40; trunk upper ground 10 30 40
}

# the same two floors with their VLANs in place, a router on one port of the ground floor, and the internet
_plan_stick() {
  _plan_floors >/dev/null; _paint_floors
  _new router
  _plug ground router lan 02:00:00:00:01:01
  on ground tc qdisc add dev router root tbf rate 20mbit burst 8k limit 100k
  on router tc qdisc add dev lan root tbf rate 20mbit burst 8k limit 100k
  trunk ground router 10 30 40
  _internet
  local name
  for name in counter manager; do ip -n $name route add default via 192.168.10.1; done
  for name in guest visitor; do ip -n $name route add default via 192.168.30.1; done
  ip -n camera route add default via 192.168.40.1
  _dns counter manager guest visitor camera
  cat <<'MAP'
upper    manager 10.20    visitor 30.60
  |
ground   counter 10.10    guest 30.50    camera 40.90
  |      (one cable: VLAN 10, 30 and 40)
router --- isp --- the internet            (every address starts with 192.168.)
MAP
}
# _legs: the three legs of the router, one per VLAN
_legs() {
  local v
  for v in 10 30 40; do
    ip -n router link add link lan name lan.$v type vlan id $v
    ip -n router addr add 192.168.$v.1/24 dev lan.$v; ip -n router link set dev lan.$v up
  done
}

# two switches joined by one cable, and a second cable lying on the floor (spare in, spare out). STP is off.
_plan_loop() {
  _office ground upper
  _new counter kitchen
  _plug ground counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug upper kitchen eth0 02:00:00:00:01:11 192.168.1.11/24
  _join ground upper
  _wire ground spare 02:00:00:00:00:71 upper spare 02:00:00:00:00:72
  local s; for s in ground upper; do ip -n $s link set dev spare down; ip -n $s link set dev spare master br0; on $s tc qdisc add dev spare root tbf rate 8mbit burst 8k limit 40k; done
  echo "counter --- ground --- upper --- kitchen. A second cable between the switches lies on the floor."
}
spare() {
  local s to=up; [ "$1" = in ] || to=down
  for s in ground upper; do ip -n $s link set dev spare $to; done
  # a switch needs a moment to notice that a cable has been plugged in
  [ $to = down ] || until ! doors ground upper | grep spare | grep -q disabled; do sleep 0.1; done
}

# three floors in a ring: every switch has a cable to the two others. STP is on.
_plan_ring() {
  _office core floor1 floor2
  _new counter kitchen manager
  _plug core counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug floor1 kitchen eth0 02:00:00:00:01:11 192.168.1.11/24
  _plug floor2 manager eth0 02:00:00:00:01:20 192.168.1.20/24
  # floor2 has the oldest switch, with the smallest MAC address
  ip -n core link set dev br0 address 02:00:00:00:cc:30; ip -n floor1 link set dev br0 address 02:00:00:00:cc:20; ip -n floor2 link set dev br0 address 02:00:00:00:cc:10
  local s; for s in core floor1 floor2; do ip -n $s link set dev br0 type bridge stp_state 1; done
  _join core floor1; _join core floor2; _join floor1 floor2
  echo "core, floor1 and floor2: a ring of three switches. counter is on core, kitchen on floor1, manager on floor2."
}

# a backup server with two cables to the switch, 20 Mbps each, and four computers
_plan_team() {
  _switch sw
  _new nas pc1 pc2 pc3 pc4
  local n; for n in 1 2 3 4; do _plug sw pc$n eth0 02:00:00:00:01:1$n 192.168.1.1$n/24; done
  for n in 1 2; do
    _wire nas cable$n 02:00:00:00:02:0$n sw cable$n 02:00:00:00:00:8$n
    on nas tc qdisc add dev cable$n root tbf rate 20mbit burst 16k limit 60k; on sw tc qdisc add dev cable$n root tbf rate 20mbit burst 16k limit 60k
  done
  echo "nas has two cables to sw (cable1 and cable2, 20 Mbps each). pc1 to pc4 are 192.168.1.11 to .14. Nothing is teamed yet."
}
# team <mode> <hash>: make one logical cable (bond0) of the two, on both sides
team() {
  local m c
  for m in nas sw; do
    ip -n $m link del bond0 2>/dev/null
    ip -n $m link add bond0 type bond mode "$1" miimon 100 xmit_hash_policy "$2"
    [ "$1" != 802.3ad ] || ip -n $m link set dev bond0 type bond lacp_rate fast
    for c in cable1 cable2; do ip -n $m link set dev $c down; ip -n $m link set dev $c master bond0; done
    ip -n $m link set dev bond0 up
  done
  ip -n sw link set dev bond0 master br0
  ip -n nas addr add 192.168.1.9/24 dev bond0
  pkill iperf3; sleep 0.2; for c in 5201 5202 5203 5204; do on nas iperf3 -s -p $c -D >/dev/null; done
  sleep 2.5
}
# copy <pc>...: all these computers send a file to the server at the same time
copy() {
  local n; for n in "$@"; do (ip netns exec "$n" iperf3 -c 192.168.1.9 -p 520${n#pc} -t 3 -f m 2>&1 | awk -v n="$n" '/receiver/ {printf "%s %.0f Mbps\n", n, $(NF - 2)} /error/ {print n, "no connection"}' >/tmp/copy.$n &) ; done
  sleep 4.5; for n in "$@"; do cat /tmp/copy.$n; done
}

# two floors with an access point on each. The phone has a radio for each of them, and uses one at a time.
_plan_roam() {
  _office ground upper
  _new counter phone router ap1 ap2
  _plug ground counter eth0 02:00:00:00:01:10 192.168.10.10/24
  _plug ground router lan 02:00:00:00:01:01
  _plug ground ap1 lan 02:00:00:00:01:31
  _plug upper ap2 lan 02:00:00:00:01:32
  _join ground upper
  local a; for a in ap1 ap2; do
    ip -n $a link add br0 type bridge mcast_snooping 0; ip -n $a link set dev br0 up; ip -n $a link set dev lan master br0
    _wire $a air 02:00:00:00:0a:0${a#ap} phone $a 02:00:00:00:01:77
    ip -n $a link set dev air master br0; ip -n phone link set dev $a down
  done
  access ground counter 10; access ground ap1 10; access upper ap2 10
  trunk ground upper 10 30; trunk upper ground 10 30; trunk ground router 10 30
  _internet
  local v; for v in 10 30; do ip -n router link add link lan name lan.$v type vlan id $v; ip -n router addr add 192.168.$v.1/24 dev lan.$v; ip -n router link set dev lan.$v up; done
  cat >/etc/lab/dhcp.conf <<'CONF'
port=0
interface=lan.10
interface=lan.30
dhcp-range=192.168.10.100,192.168.10.150,12h
dhcp-range=192.168.30.100,192.168.30.150,12h
dhcp-option=option:dns-server,198.51.100.53
dhcp-sequential-ip
dhcp-authoritative
no-ping
CONF
  dhcpd
  _dns phone; _gate 192.168.10.1 counter
  echo "ap1 is on the ground floor, ap2 upstairs. The phone is switched off (walk ap1, walk ap2)."
}
# walk <ap>: the phone leaves the access point it is using and joins this one, then asks for an address
walk() {
  local a; for a in ap1 ap2; do [ $a = "$1" ] || { ip -n phone addr flush dev $a; ip -n phone link set dev $a down; }; done
  ip -n phone link set dev "$1" up
  on phone udhcpc -i "$1" -n -q -t 3 -T 1 -s /etc/lab/dhcp-client.sh 2>&1 | sed -n 's/^udhcpc: lease of \([0-9.]*\).*/phone on '"$1"': \1/p'
}

# --- Part 6 ---

# _routers <name>...: machines that pass letters on
_routers() { local r; _new "$@"; for r in "$@"; do on "$r" sysctl -qw net.ipv4.ip_forward=1 net.ipv4.conf.all.rp_filter=0 net.ipv4.conf.default.rp_filter=0; done; }
# _line <router> <address/mask> <router> <address/mask> [speed] [delay each way]: a line between two cities.
# The card is called by the name of the other end.
_line() {
  _port=$((_port + 2))
  _wire "$1" "$3" "02:00:00:00:06:$(printf %02x $((_port - 1)))" "$3" "$1" "02:00:00:00:06:$(printf %02x $_port)"
  ip -n "$1" addr add "$2" dev "$3"; ip -n "$3" addr add "$4" dev "$1"
  on "$1" tc qdisc add dev "$3" root netem delay "${6:-5ms}" rate "${5:-50mbit}" limit 1000
  on "$3" tc qdisc add dev "$1" root netem delay "${6:-5ms}" rate "${5:-50mbit}" limit 1000
}
# _house <router> <router's address/mask> <machine> <its address/mask>: the network behind a router, with one computer
_house() {
  _port=$((_port + 2))
  _wire "$1" lan "02:00:00:00:07:$(printf %02x $((_port - 1)))" "$3" eth0 "02:00:00:00:07:$(printf %02x $_port)"
  ip -n "$1" addr add "$2" dev lan; ip -n "$3" addr add "$4" dev eth0; ip -n "$3" route add default via "${2%/*}"
}
# speak <router> <daemon>...: that router starts to speak a routing protocol. Its settings come from stdin
speak() {
  local r=$1 d; shift
  mkdir -p "/etc/frr/$r" "/var/run/frr/$r" /var/log/frr; { echo "hostname $r"; echo "log file /var/log/frr/$r.log"; cat; } >"/etc/frr/$r/frr.conf"
  chown -R frr:frr /etc/frr /var/run/frr /var/log/frr
  # Some hosts guard programs by their path, even inside a container. Ours run from a place of their own.
  [ -d /opt/routing ] || cp -r /usr/lib/frr /opt/routing
  touch "/etc/frr/$r/vtysh.conf"
  for d in mgmtd zebra "$@"; do on "$r" "/opt/routing/$d" -d -N "$r" >/dev/null 2>&1; done
  on "$r" vtysh -N "$r" -b >/dev/null 2>&1
}
# ask <router> <question>: for example: ask dhaka "show ip route"
ask() { on "$1" vtysh -N "$1" -c "$2" 2>/dev/null | grep -v '^$'; }
# tell <router> <line>...: change its settings, line by line
tell() { local r=$1 l; shift; { echo "configure terminal"; for l in "$@"; do echo "$l"; done; } | on "$r" vtysh -N "$r" 2>&1 | grep '^%'; }

# way <machine> <address>: the routers on the way, one after another
way() { on "$1" traceroute -n -q 1 -w 1 -m "${3:-12}" "$2" | awk 'NR > 1 {printf "%s%s", (NR > 2 ? " > " : ""), $2} END {print ""}'; }

# three offices and three lines between them. No router knows more than its own cables
_plan_branches() {
  _routers dhaka ctg syl; _new counter karim shiuli
  _house dhaka 10.47.0.1/24 counter 10.47.0.10/24
  _house ctg 10.47.1.1/24 karim 10.47.1.10/24
  _house syl 10.47.2.1/24 shiuli 10.47.2.10/24
  _line dhaka 10.47.255.1/30 ctg 10.47.255.2/30
  _line dhaka 10.47.255.5/30 syl 10.47.255.6/30
  _line ctg 10.47.255.9/30 syl 10.47.255.10/30
  cat <<'MAP'
dhaka  10.47.0.0/24  counter .10     dhaka .1 --- .2 ctg     (10.47.255.0/30)
ctg    10.47.1.0/24  karim   .10     dhaka .5 --- .6 syl     (10.47.255.4/30)
syl    10.47.2.0/24  shiuli  .10     ctg   .9 --- .10 syl    (10.47.255.8/30)
MAP
}

# _ospf <router>...: these routers speak OSPF on every line, and not in the office (lan). The lab is impatient
# (it does not wait 40 seconds to notice a dead neighbour, it waits 3)
_ospf() {
  local r c
  for r in "$@"; do
    { echo "router ospf"; echo " ospf router-id $(ip -n "$r" -o -4 addr show dev lan | awk '{sub("/.*", "", $4); print $4}')"; echo " network 10.47.0.0/16 area 0"; echo " passive-interface lan"
      for c in $(ip -n "$r" -o link show | sed -n 's/^[0-9]*: \([a-z0-9]*\)@.*/\1/p'); do
        [ "$c" = lan ] || printf 'interface %s\n ip ospf network point-to-point\n ip ospf hello-interval 1\n ip ospf dead-interval 3\n' "$c"
      done; } | speak "$r" ospfd
  done
}
# friends <router> <how many>: wait until this router has that many neighbours in full agreement
friends() { local i; for i in $(seq 60); do [ "$(ask "$1" "show ip ospf neighbor" | grep -c Full)" -ge "$2" ] && return; sleep 0.3; done; echo "$1: no agreement"; }

# the same three offices, but the line between dhaka and ctg is an old radio line: 3 Mbps
_plan_slowline() {
  _plan_branches >/dev/null
  on dhaka tc qdisc change dev ctg root netem delay 5ms rate 3mbit limit 100; on ctg tc qdisc change dev dhaka root netem delay 5ms rate 3mbit limit 100
  echo "dhaka --- ctg is a radio line of 3 Mbps. dhaka --- syl and syl --- ctg are fibre, 50 Mbps."
}
# _rip <router>...: these routers speak RIP, with quicker clocks than usual (5, 15 and 10 seconds)
_rip() {
  local r
  for r in "$@"; do printf 'router rip\n timers basic 5 15 10\n network 10.47.0.0/16\n passive-interface lan\n' | speak "$r" ripd; done
  for r in $(seq 40); do [ "$(ip -n "$1" route | grep -c 'proto rip')" -ge 3 ] && break; sleep 0.25; done
}

# the shop with two lines to the internet, from two providers
_plan_twolines() {
  _routers router isp1 isp2 big; _new counter web home
  _house router 192.168.1.1/24 counter 192.168.1.10/24
  _line router 203.0.113.10/24 isp1 203.0.113.1/24 50mbit 2ms
  _line router 192.0.2.10/25 isp2 192.0.2.1/25 10mbit 10ms
  _line isp1 10.99.1.1/30 big 10.99.1.2/30 1000mbit 3ms
  _line isp2 10.99.2.1/30 big 10.99.2.2/30 1000mbit 3ms
  _switch dc
  _plug dc big dc 02:00:00:00:03:01 198.51.100.1/24
  _plug dc web eth0 02:00:00:00:03:80 198.51.100.80/24; ip -n web route add default via 198.51.100.1
  _wire big home 02:00:00:00:06:91 home eth0 02:00:00:00:06:92
  ip -n big addr add 192.0.2.129/25 dev home; ip -n home addr add 192.0.2.150/25 dev eth0; ip -n home route add default via 192.0.2.129
  ip -n isp1 route add default via 10.99.1.2; ip -n isp2 route add default via 10.99.2.2
  ip -n big route add 203.0.113.0/24 via 10.99.1.1; ip -n big route add 192.0.2.0/25 via 10.99.2.1
  on router nft 'table ip nat { chain out { type nat hook postrouting priority srcnat; oifname { "isp1", "isp2" } masquerade; }; }'
  # like real providers: a letter with somebody else's sender address does not get through
  on isp1 nft 'table ip guard { chain in { type filter hook forward priority 0; iifname "router" ip saddr != 203.0.113.0/24 drop; }; }'
  on isp2 nft 'table ip guard { chain in { type filter hook forward priority 0; iifname "router" ip saddr != 192.0.2.0/25 drop; }; }'
  ip -n router route add default via 203.0.113.1 metric 100
  _web
  cat <<'MAP'
counter 192.168.1.10 --- router --- isp1 (203.0.113.1, 50 Mbps) --- big --- web 198.51.100.80
                                \-- isp2 (192.0.2.1, 10 Mbps) ---/   \-- home 192.0.2.150
The second line (192.0.2.10) is plugged in, but no route uses it yet.
MAP
}

# provider <isp1|isp2> <dead|alive>: this provider swallows everything, but its light stays on
provider() { on $1 nft delete table ip dead 2>/dev/null; [ "$2" = alive ] || on $1 nft 'table ip dead { chain f { type filter hook forward priority -5; policy drop; }; }'; }

# two routers for one shop. Both have a line to the internet, and both know the address 192.168.1.1
_plan_pair() {
  _switch sw; _routers r1 r2 isp; _new counter
  _plug sw counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug sw r1 lan 02:00:00:00:01:02 192.168.1.2/24
  _plug sw r2 lan 02:00:00:00:01:03 192.168.1.3/24
  _line r1 203.0.113.10/30 isp 203.0.113.9/30 50mbit 5ms; ip -n isp link set dev r1 down; ip -n isp link set dev r1 up
  _line r2 203.0.113.14/30 isp 203.0.113.13/30 50mbit 5ms
  _switch dc; _new web
  _plug dc isp dc 02:00:00:00:03:01 198.51.100.1/24
  _plug dc web eth0 02:00:00:00:03:80 198.51.100.80/24; ip -n web route add default via 198.51.100.1
  _web
  ip -n r1 route add default via 203.0.113.9; ip -n r2 route add default via 203.0.113.13
  local r; for r in r1 r2; do on $r nft 'table ip nat { chain out { type nat hook postrouting priority srcnat; oifname "isp" masquerade; }; }'; done
  ip -n counter route add default via 192.168.1.1
  echo "counter --- sw --- r1 (192.168.1.2) and r2 (192.168.1.3) --- isp --- web 198.51.100.80"
  echo "The counter's gateway is 192.168.1.1. Nobody has that address yet."
}
# share <r1|r2> <priority>: start VRRP on this router (settings in /etc/lab/<router>.vrrp)
share() {
  local r=$1; mkdir -p /run/vrrp
  [ -f /etc/lab/$r.vrrp ] && [ -z "$2" ] || cat >/etc/lab/$r.vrrp <<CONF
vrrp_instance shop {
  interface lan
  virtual_router_id 10
  priority $2
  advert_int 1
  virtual_ipaddress {
    192.168.1.1/24
  }
}
CONF
  # the old one says goodbye first, and only then the new one starts
  if [ -f /run/vrrp/$r.pid ]; then kill "$(cat /run/vrrp/$r.pid)" 2>/dev/null; for _ in $(seq 40); do pgrep -f "/etc/lab/$r.vrrp" >/dev/null || break; sleep 0.1; done; fi
  on $r keepalived -f /etc/lab/$r.vrrp -p /run/vrrp/$r.pid -r /run/vrrp/$r.vrrp.pid -l -g /var/log/$r.vrrp.log 2>/dev/null
}
# dies <r1|r2>: somebody pulls the plug of this router. wakes <r1|r2>: and puts it back
dies() { local r=$1; kill -9 "$(cat /run/vrrp/$r.pid)" "$(cat /run/vrrp/$r.vrrp.pid)" 2>/dev/null; rm -f /run/vrrp/$r.*; ip -n $r link set dev lan down; ip -n $r addr del 192.168.1.1/24 dev lan 2>/dev/null; }
wakes() { ip -n $1 link set dev lan up; share $1; }
# owner: which router has 192.168.1.1 right now?
owner() { local r; for r in r1 r2; do ip -n $r addr show dev lan | grep -q '192.168.1.1/' && echo -n "$r has 192.168.1.1  "; done; echo; }

# _bgp <router> <its AS number> <its prefix, or -> <neighbour's address>:<neighbour's AS number>...
_bgp() {
  local r=$1 as=$2 prefix=$3 n; shift 3
  [ "$prefix" = - ] || ip -n "$r" route add blackhole "$prefix" metric 4000
  { echo "router bgp $as"; echo " bgp router-id $(ip -n "$r" -o -4 addr show scope global | awk '{sub("/.*", "", $4); print $4; exit}')"
    echo " no bgp ebgp-requires-policy"; echo " bgp bestpath compare-routerid"; echo " no bgp default ipv4-unicast"; echo " timers bgp 1 3"
    for n in "$@"; do printf ' neighbor %s remote-as %s\n neighbor %s timers connect 1\n neighbor %s advertisement-interval 0\n' "${n%:*}" "${n#*:}" "${n%:*}" "${n%:*}"; done
    echo " address-family ipv4 unicast"; [ "$prefix" = - ] || echo "  network $prefix"
    for n in "$@"; do echo "  neighbor ${n%:*} activate"; done; } | speak "$r" bgpd
}
# knows <router> <prefix>: wait until this router has a path to that prefix
knows() { local i; for i in $(seq 80); do ask "$1" "show ip bgp $2" | grep -q 'best' && return; sleep 0.25; done; echo "$1 knows no path to $2"; }

# a small internet: six companies, each with its own number (AS) and its own addresses
_plan_world() {
  _routers shop isp1 isp2 big far other; _new web home stranger rafi game
  _house shop 198.18.1.1/24 web 198.18.1.80/24
  _house far 198.18.64.1/24 home 198.18.64.50/24
  _house other 198.18.128.1/24 stranger 198.18.128.50/24
  _house isp1 198.18.32.1/24 rafi 198.18.32.50/24
  _house isp2 198.18.36.1/24 game 198.18.36.80/24
  _line shop 10.99.1.1/30 isp1 10.99.1.2/30 50mbit 2ms
  _line shop 10.99.2.1/30 isp2 10.99.2.2/30 50mbit 2ms
  _line isp1 10.99.3.1/30 big 10.99.3.2/30 100mbit 5ms
  _line isp2 10.99.4.1/30 big 10.99.4.2/30 100mbit 15ms
  _line far 10.99.5.1/30 big 10.99.5.2/30 100mbit 5ms
  _line other 10.99.6.1/30 big 10.99.6.2/30 100mbit 5ms
  _bgp shop 64496 198.18.0.0/22 10.99.1.2:64501 10.99.2.2:64502
  _bgp isp1 64501 198.18.32.0/22 10.99.1.1:64496 10.99.3.2:64500
  _bgp isp2 64502 198.18.36.0/22 10.99.2.1:64496 10.99.4.2:64500
  _bgp big 64500 198.18.48.0/22 10.99.3.1:64501 10.99.4.1:64502 10.99.5.1:64510 10.99.6.1:64511
  _bgp far 64510 198.18.64.0/22 10.99.5.2:64500
  _bgp other 64511 198.18.128.0/22 10.99.6.2:64500
  _web; knows far 198.18.0.0/22; knows shop 198.18.64.0/22; knows shop 198.18.128.0/22; sleep 1
  cat <<'MAP'
shop   AS64496  198.18.0.0/22     web .1.80      --- isp1 and isp2
isp1   AS64501  198.18.32.0/22    rafi .32.50    --- big
isp2   AS64502  198.18.36.0/22    game .36.80    --- big
big    AS64500  198.18.48.0/22                   (carries letters for everybody)
far    AS64510  198.18.64.0/22    home .64.50    --- big
other  AS64511  198.18.128.0/22   stranger .128.50 --- big
MAP
}

# two providers in one city. Their only common road goes through another country, 40 milliseconds away
_plan_city() {
  _routers isp1 isp2 abroad cdn1 cdn2; _new rafi game
  _house isp1 198.18.32.1/24 rafi 198.18.32.50/24
  _house isp2 198.18.36.1/24 game 198.18.36.80/24
  _line isp1 10.99.1.1/30 abroad 10.99.1.2/30 100mbit 20ms
  _line isp2 10.99.2.1/30 abroad 10.99.2.2/30 100mbit 20ms
  # the two are in one building already, but nobody has connected them (exchange on, exchange off)
  _line isp1 10.99.3.1/30 isp2 10.99.3.2/30 1000mbit 1ms
  ip -n isp1 link set dev isp2 down
  _line cdn1 10.99.4.1/30 abroad 10.99.4.2/30 100mbit 1ms
  _line cdn2 10.99.5.1/30 isp2 10.99.5.2/30 100mbit 1ms
  _bgp isp1 64501 198.18.32.0/22 10.99.1.2:64500 10.99.3.2:64502
  _bgp isp2 64502 198.18.36.0/22 10.99.2.2:64500 10.99.3.1:64501 10.99.5.1:64520
  _bgp abroad 64500 198.18.48.0/22 10.99.1.1:64501 10.99.2.1:64502 10.99.4.1:64520
  # over the cable in the building each one names only itself and its own customers
  tell isp1 "ip prefix-list ours permit 198.18.32.0/22" "router bgp 64501" "address-family ipv4 unicast" "neighbor 10.99.3.2 prefix-list ours out"
  tell isp2 "ip prefix-list ours permit 198.18.36.0/22" "ip prefix-list ours permit 198.18.52.0/22" "router bgp 64502" "address-family ipv4 unicast" "neighbor 10.99.3.1 prefix-list ours out"
  knows isp1 198.18.36.0/22; knows isp2 198.18.32.0/22; sleep 1
  cat <<'MAP'
rafi (198.18.32.50) --- isp1 --- abroad --- isp2 --- game (198.18.36.80)
isp1 and isp2 have routers in the same building. The cable between them is not plugged in.
MAP
}
# fakeshop: the stranger builds a page that looks like the shop, at the same address. twins: two warehouses with one address
fakeshop() {
  ip -n stranger addr add 198.18.1.80/32 dev lo; ip -n other route add 198.18.1.0/24 via 198.18.128.50
  mkdir -p /tmp/fake; echo '<h1>Rina Cafe</h1> <p>Please type your card number again</p>' >/tmp/fake/index.html
  (on stranger python3 -m http.server 80 -d /tmp/fake >/dev/null 2>&1 &); sleep 1
}
twins() {
  local c
  for c in cdn1 cdn2; do
    ip -n $c addr add 198.18.52.1/24 dev lo; mkdir -p /tmp/$c; echo "a picture from $c" >/tmp/$c/index.html
    (on $c python3 -m http.server 80 -d /tmp/$c >/dev/null 2>&1 &)
  done
  _bgp cdn1 64520 198.18.52.0/22 10.99.4.2:64500; _bgp cdn2 64520 198.18.52.0/22 10.99.5.2:64502
  knows isp1 198.18.52.0/22; knows isp2 198.18.52.0/22; sleep 4
}
exchange() { local to=up; [ "$1" = on ] || to=down; ip -n isp1 link set dev isp2 $to; sleep 4; }

# --- Part 7 ---

# try <machine> <url>: does it open?
try() { on "$1" curl -s -m 2 -o /dev/null "$2" && echo "$1 -> $2 yes" || echo "$1 -> $2 no"; }

# the office, a yard in front of it (the DMZ) with the public website, and the internet
_plan_yard() {
  _switch sw
  _new counter db site home router
  _plug sw counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug sw db eth0 02:00:00:00:01:60 192.168.1.60/24
  _plug sw router lan 02:00:00:00:01:01 192.168.1.1/24
  _wire site eth0 02:00:00:00:01:80 router dmz 02:00:00:00:01:02
  ip -n site addr add 192.168.50.80/24 dev eth0; ip -n router addr add 192.168.50.1/24 dev dmz
  _internet
  _gate 192.168.1.1 counter db; _gate 192.168.50.1 site
  _wire isp home 02:00:00:00:06:03 home eth0 02:00:00:00:06:50
  ip -n isp addr add 192.0.2.1/25 dev home; ip -n home addr add 192.0.2.50/25 dev eth0; _gate 192.0.2.1 home
  on router nft -f - <<'NFT'
add chain ip nat in { type nat hook prerouting priority dstnat; }
add rule ip nat in iifname "wan" tcp dport 80 dnat to 192.168.50.80
NFT
  mkdir -p /srv/site /srv/files; echo '<h1>Order online</h1>' >/srv/site/index.html; echo 'Mitu 22000, Bhola 25000' >/srv/files/salaries.txt
  (on site python3 -m http.server 80 -d /srv/site >/dev/null 2>&1 &)
  (on db python3 -m http.server 5432 -d /srv/site >/dev/null 2>&1 &)   # stands for the database
  (on db python3 -m http.server 8080 -d /srv/files >/dev/null 2>&1 &)  # the shared folder, on the same machine
  sleep 0.5
  cat <<'MAP'
office  192.168.1.0/24    counter .10, db .60 (orders on port 5432, a shared folder on port 8080)
yard    192.168.50.0/24   site .80 (the public website; port 80 of 203.0.113.10 leads to it)
home    192.0.2.50        a customer, somewhere on the internet
MAP
}

# liar on|off: in this lab only, the laptop tells the counter "I am the router" and tells the router "I am the counter"
liar() {
  pkill -f /etc/lab/liar.py; [ "$1" = on ] || { sleep 0.3; return; }
  on laptop sysctl -qw net.ipv4.ip_forward=1 net.ipv4.conf.all.send_redirects=0 net.ipv4.conf.eth0.send_redirects=0
  cat >/etc/lab/liar.py <<'CODE'
import socket
import time

def mac(text):
    return bytes.fromhex(text.replace(":", ""))

me = mac("02:00:00:00:01:12")
lies = [("192.168.1.1", "192.168.1.10", mac("02:00:00:00:01:10")), ("192.168.1.10", "192.168.1.1", mac("02:00:00:00:01:01"))]
card = socket.socket(socket.AF_PACKET, socket.SOCK_RAW)
card.bind(("eth0", 0))
while True:
    for pretend, victim, victim_mac in lies:
        card.send(victim_mac + me + bytes.fromhex("08060001080006040002") + me + socket.inet_aton(pretend) + victim_mac + socket.inet_aton(victim))
    time.sleep(1)
CODE
  (on laptop python3 /etc/lab/liar.py >/dev/null 2>&1 &); sleep 1.5
}

# a server on the internet with a login on port 2222, its owner at home, and a stranger
_plan_porch() {
  _plan_front >/dev/null
  _new stranger
  _wire isp stranger 02:00:00:00:06:05 stranger eth0 02:00:00:00:06:66
  ip -n isp addr add 192.0.2.129/25 dev stranger; ip -n stranger addr add 192.0.2.200/25 dev eth0; _gate 192.0.2.129 stranger
  cat >/etc/lab/login.py <<'CODE'
import socketserver
import time

class Login(socketserver.StreamRequestHandler):
    def handle(self):
        self.wfile.write(b"password: ")
        word = self.rfile.readline().strip()
        good = word == b"seven-cups-of-tea"
        with open("/var/log/login.log", "a") as log:
            print(time.strftime("%H:%M:%S"), "accepted" if good else "failed", "password for rina from", self.client_address[0], file=log)
        self.wfile.write(b"welcome, Rina\n" if good else b"no\n")

class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True

Server(("", 2222), Login).serve_forever()
CODE
  : >/var/log/login.log; (on web python3 /etc/lab/login.py >/dev/null 2>&1 &); sleep 0.5
  echo "web (198.51.100.80) is Rina's server. Port 2222 asks for a password and writes /var/log/login.log."
  echo "Rina is at home (192.0.2.50). A stranger is at 192.0.2.200."
}
# login <machine> <password>: try to log in once
login() { local answer; answer=$( { sleep 0.05; echo "$2"; } | on "$1" timeout 2 nc -N 198.51.100.80 2222 2>/dev/null); echo "${answer:-no answer}" | sed 's/^password: //'; }

# a small shop window on web, and a crowd that starts conversations and never finishes them
_plan_crowd() {
  _plan_front >/dev/null
  _new crowd
  _wire isp crowd 02:00:00:00:06:05 crowd eth0 02:00:00:00:06:66
  ip -n isp addr add 192.0.2.129/25 dev crowd; ip -n crowd addr add 192.0.2.200/25 dev eth0; _gate 192.0.2.129 crowd
  # the crowd never hears the answer, so it never says the third word of the handshake
  on crowd nft 'table ip deaf { chain i { type filter hook input priority -300; tcp flags & (syn | ack) == syn | ack drop; }; }'
  on web sysctl -qw net.ipv4.tcp_syncookies=0 net.ipv4.tcp_max_syn_backlog=64 net.core.somaxconn=64
  (on web python3 -c 'import http.server, socketserver
class Window(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True; request_queue_size = 64
import os; os.chdir("/srv/shop"); Server(("", 80), Window).serve_forever()' >/dev/null 2>&1 &)
  sleep 0.5
  echo "web (198.51.100.80) has a waiting bench for 64 half-open conversations. home (192.0.2.50) is a customer."
}
# crowd <seconds>: 100 conversations are begun and left half-open
crowd() {
  (on crowd python3 -c 'import socket, sys, time
friends = []
for _ in range(100):
    s = socket.socket(); s.setblocking(False); s.connect_ex(("198.51.100.80", 80)); friends.append(s)
time.sleep(float(sys.argv[1]))' "$1" >/dev/null 2>&1 &); sleep 1
}

# two offices and a house, each behind its own router and NAT. Between them only the internet, which knows no private address
_plan_tunnel() {
  _routers dhaka ctg flat isp; _new counter karim rina web
  _house dhaka 10.47.0.1/24 counter 10.47.0.10/24
  _house ctg 10.47.1.1/24 karim 10.47.1.10/24
  _house flat 192.168.0.1/24 rina 192.168.0.20/24
  _line dhaka 203.0.113.10/24 isp 203.0.113.1/24 50mbit 5ms
  _line ctg 192.0.2.10/25 isp 192.0.2.1/25 50mbit 5ms
  _line flat 192.0.2.130/25 isp 192.0.2.129/25 50mbit 5ms
  _wire isp web 02:00:00:00:03:01 web eth0 02:00:00:00:03:80
  ip -n isp addr add 198.51.100.1/24 dev web; ip -n web addr add 198.51.100.80/24 dev eth0; ip -n web route add default via 198.51.100.1
  local r; ip -n dhaka route add default via 203.0.113.1; ip -n ctg route add default via 192.0.2.1; ip -n flat route add default via 192.0.2.129
  for r in dhaka ctg flat; do on $r nft 'table ip nat { chain out { type nat hook postrouting priority srcnat; oifname "isp" masquerade; }; }'; done
  on isp nft 'table ip rules { chain f { type filter hook forward priority 0; ip saddr { 10.0.0.0/8, 192.168.0.0/16 } drop; ip daddr { 10.0.0.0/8, 192.168.0.0/16 } reject; }; }'
  _web; mkdir -p /srv/orders /etc/wg; rm -f /etc/wg/*; echo "today: 214 orders" >/srv/orders/index.html
  head -c 200000 /dev/zero | tr '\0' x >/srv/orders/big.txt
  (on counter python3 -m http.server 8080 -d /srv/orders >/dev/null 2>&1 &); sleep 0.5
  cat <<'MAP'
counter 10.47.0.10   --- dhaka (203.0.113.10) ---\
karim   10.47.1.10   --- ctg   (192.0.2.10)   ---- isp --- web 198.51.100.80
rina    192.168.0.20 --- flat  (192.0.2.130)  ---/
MAP
}
# keys <name>...: a secret and a public key for each, in /etc/wg
keys() { local n; for n in "$@"; do (umask 077; wg genkey >/etc/wg/$n.key); wg pubkey </etc/wg/$n.key >/etc/wg/$n.pub; done; }
# tunnel <machine> <address/mask> <file>: a wg0 card with these settings, and a route for everything that AllowedIPs names.
# In the file, SECRET(name) and PUBLIC(name) stand for the keys
tunnel() {
  local n net; cp "$3" /tmp/$1.wg
  for n in $(ls /etc/wg/*.key | xargs -n 1 basename | sed 's/.key//'); do sed -i "s#SECRET($n)#$(cat /etc/wg/$n.key)#; s#PUBLIC($n)#$(cat /etc/wg/$n.pub)#" /tmp/$1.wg; done
  ip -n "$1" link del wg0 2>/dev/null; ip -n "$1" link add wg0 type wireguard; on "$1" wg setconf wg0 /tmp/$1.wg
  ip -n "$1" addr add "$2" dev wg0; ip -n "$1" link set wg0 mtu 1420 up
  for net in $(on "$1" wg show wg0 allowed-ips | cut -f2-); do [ "$net" = 0.0.0.0/0 ] || ip -n "$1" route replace "$net" dev wg0; done
}

# the shop with its certificates, a staff page on web that is ours to guard, and Rina at home
_plan_badges() {
  _plan_certs >/dev/null
  on web nginx -c /etc/lab/nginx.conf -s stop 2>/dev/null
  _new home
  _wire isp home 02:00:00:00:06:03 home eth0 02:00:00:00:06:50
  ip -n isp addr add 192.0.2.1/25 dev home; ip -n home addr add 192.0.2.50/25 dev eth0; _gate 192.0.2.1 home
  openssl req -x509 -newkey rsa:2048 -nodes -days 1800 -subj "/CN=Rina Cafe Staff" -addext "keyUsage=critical,keyCertSign,cRLSign" -keyout /etc/certs/staff.key -out /etc/certs/staff.crt 2>/dev/null
  mkdir -p /srv/staff; echo "salaries: Mitu 22000, Bhola 25000" >/srv/staff/salaries; echo "today: 214 orders" >/srv/staff/orders
  echo "the shop, with the staff pages (/orders and /salaries) in /srv/staff on web. Nothing guards them yet, and nothing runs."
}
# badge <name> <team> [ends, in days]: the shop signs a badge (a client certificate): /etc/certs/<name>.crt and .key
badge() {
  openssl req -newkey rsa:2048 -nodes -subj "/O=$2/CN=$1" -keyout /etc/certs/$1.key -out /tmp/$1.csr 2>/dev/null
  openssl x509 -req -in /tmp/$1.csr -CA /etc/certs/staff.crt -CAkey /etc/certs/staff.key \
    -not_before "$(date -u -d '-60 days' +%Y%m%d%H%M%SZ)" -not_after "$(date -u -d "${3:-30} days" +%Y%m%d%H%M%SZ)" -out /etc/certs/$1.crt 2>/dev/null
}
# visit <machine> <badge, or -> <page>: open a staff page with this badge
visit() {
  local who=(); [ "$2" = - ] || who=(--cert "/etc/certs/$2.crt" --key "/etc/certs/$2.key")
  on "$1" curl -s -m 3 "${who[@]}" -w '%{http_code}\n' "https://rinacafe.example$3" | sed 's/<[^>]*>//g' | grep -v '^[[:space:]]*$' | grep -v '^nginx' | tail -n 2 | tr '\r\n' '  '; echo
}

# --- Part 8 ---

# somebody at home, on the internet
_home() {
  _new home
  _wire isp home 02:00:00:00:06:03 home eth0 02:00:00:00:06:50
  ip -n isp addr add 192.0.2.1/25 dev home; ip -n home addr add 192.0.2.50/25 dev eth0; _gate 192.0.2.1 home
}
# _says <machine> <port> <words> [address to listen on]: a program that answers every web request with these words
_says() {
  cat >/etc/lab/says.py <<'CODE'
import http.server
import sys

class Page(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(sys.argv[2].encode() + b"\n")
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer((sys.argv[3], int(sys.argv[1])), Page).serve_forever()
CODE
  (on "$1" python3 /etc/lab/says.py "$2" "$3" "${4:-0.0.0.0}" >/dev/null 2>&1 &)
}
# box <server> <bridge> <name> <address/mask>: a room on this server, with a cable to the bridge. The bridge is its way out
box() {
  local door; door=$(ip -n "$1" -4 -br addr show dev "$2" | awk '{sub("/.*", "", $3); print $3}')
  _new "$3"; ip -n "$1" link add "$3" type veth peer name eth0 netns "$3"
  on "$1" ethtool -K "$3" tx off tso off gso off gro off >/dev/null 2>&1; on "$3" ethtool -K eth0 tx off tso off gso off gro off >/dev/null 2>&1
  ip -n "$1" link set "$3" master "$2" up; ip -n "$3" link set eth0 up; ip -n "$3" addr add "$4" dev eth0
  [ -z "$door" ] || ip -n "$3" route add default via "$door"
}

# one server on the internet, with nothing on it
_plan_server() {
  _new server; _internet server eth0; on server sysctl -qw net.ipv4.ip_forward=0; _home
  echo "server 203.0.113.10 --- isp --- web 198.51.100.80, dns 198.51.100.53, home 192.0.2.50"
}

# the same server, with the things Docker makes: a bridge, two containers, NAT, and two published ports
_plan_docker() {
  _plan_server >/dev/null; on server sysctl -qw net.ipv4.ip_forward=1
  ip -n server link add docker0 type bridge; ip -n server addr add 172.17.0.1/16 dev docker0; ip -n server link set docker0 up
  box server docker0 site 172.17.0.2/16; box server docker0 db 172.17.0.3/16
  _says site 80 "Order online"; _says db 5432 "customers: 4120 names and phone numbers"
  on server nft -f - <<'NFT'
table ip docker {
  chain published {
    type nat hook prerouting priority dstnat; policy accept;
    ip daddr 203.0.113.10 tcp dport 80 counter dnat to 172.17.0.2:80
    ip daddr 203.0.113.10 tcp dport 5432 counter dnat to 172.17.0.3:5432
  }
  chain leaving {
    type nat hook postrouting priority srcnat; policy accept;
    ip saddr 172.17.0.0/16 oifname != "docker0" masquerade
  }
}
table inet firewall {
  chain in {
    type filter hook input priority filter; policy drop;
    iifname "lo" accept
    ct state established,related accept
    tcp dport { 22, 80 } counter accept
    tcp dport 5432 counter drop
  }
}
NFT
  sleep 0.5
  cat <<'MAP'
server 203.0.113.10    docker0 172.17.0.1
  site 172.17.0.2      port 80,   published as 80
  db   172.17.0.3      port 5432, published as 5432
home   192.0.2.50      somebody on the internet
MAP
}

# two servers in two racks, a router between them. On each a room of the same network, 172.20.0.0/24
_plan_racks() {
  _new s1 s2 core
  _wire s1 eth0 02:00:00:00:07:11 core rack1 02:00:00:00:07:01; _wire s2 eth0 02:00:00:00:07:12 core rack2 02:00:00:00:07:02
  ip -n s1 addr add 10.0.1.11/24 dev eth0; ip -n core addr add 10.0.1.1/24 dev rack1; ip -n s1 route add default via 10.0.1.1
  ip -n s2 addr add 10.0.2.12/24 dev eth0; ip -n core addr add 10.0.2.1/24 dev rack2; ip -n s2 route add default via 10.0.2.1
  on core sysctl -qw net.ipv4.ip_forward=1
  local n; for n in s1 s2; do ip -n $n link add br0 type bridge mcast_snooping 0; ip -n $n link set br0 up; done
  box s1 br0 site 172.20.0.11/24; box s2 br0 db 172.20.0.12/24
  ip -n site link set eth0 address 02:00:00:00:20:11; ip -n db link set eth0 address 02:00:00:00:20:12
  mkdir -p /srv/db; echo "tables: 12" >/srv/db/small; head -c 60000 /dev/zero | tr '\0' x >/srv/db/menu
  (on db python3 -m http.server 8080 -d /srv/db >/dev/null 2>&1 &); sleep 0.5
  cat <<'MAP'
s1 10.0.1.11 (inside: site 172.20.0.11) --- core --- s2 10.0.2.12 (inside: db 172.20.0.12, port 8080)
MAP
}

# pod <node> <name> <address>: a pod that answers on port 8080 with its own name. Its node knows a road to this one address
pod() {
  _new "$2"; ip -n "$1" link add "$2" type veth peer name eth0 netns "$2"; ip -n "$1" link set "$2" up; ip -n "$2" link set eth0 up
  on "$1" sysctl -qw net.ipv4.conf.$2.proxy_arp=1 net.ipv4.neigh.$2.proxy_delay=0; ip -n "$1" route add "$3" dev "$2"
  ip -n "$2" addr add "$3/32" dev eth0; ip -n "$2" route add 169.254.1.1 dev eth0 scope link; ip -n "$2" route add default via 169.254.1.1
  _says "$2" 8080 "hello from $2"; mkdir -p /etc/netns/$2
  printf '%s\n' "search default.svc.cluster.local svc.cluster.local cluster.local" "nameserver 10.96.0.10" "options ndots:5" >/etc/netns/$2/resolv.conf
}
# service <name> <address:port> <pod address:port>...: on every node, whoever calls this address reaches one of these pods
service() {
  local name=$1 vip=${2%:*} port=${2#*:} n i=0 map= own= to; shift 2
  for to in "$@"; do map="$map${map:+, }$i : ${to%:*} . ${to#*:}"; own="$own${own:+, }${to%:*} . ${to%:*}"; i=$((i + 1)); done
  for n in n1 n2; do
    { echo "table ip svc_$name"; echo "delete table ip svc_$name"; [ $i -eq 0 ] || cat <<NFT
table ip svc_$name {
  chain pick { meta l4proto { tcp, udp } dnat ip to numgen random mod $i map { $map }
  }
  chain from_pods { type nat hook prerouting priority dstnat; ip daddr $vip meta l4proto { tcp, udp } th dport $port jump pick
  }
  chain from_node { type nat hook output priority dstnat; ip daddr $vip meta l4proto { tcp, udp } th dport $port jump pick
  }
  chain to_itself { type nat hook postrouting priority srcnat; ip saddr . ip daddr { $own } masquerade
  }
}
NFT
    } | on $n nft -f -
  done
}
# a very small cluster: two nodes, a client pod, three pods of one shop, and the name server of the cluster
_plan_cluster() {
  _switch lan; _new n1 n2
  _plug lan n1 eth0 02:00:00:00:08:11 10.0.0.11/24; _plug lan n2 eth0 02:00:00:00:08:12 10.0.0.12/24
  local n; for n in 1 2; do
    on n$n sysctl -qw net.ipv4.ip_forward=1; ip -n n$n route add default via 10.0.0.1
    ip -n n$n route add 10.244.$((3 - n)).0/24 via 10.0.0.1$((3 - n))
  done
  pod n1 client 10.244.1.50; pod n1 web1 10.244.1.11; pod n2 web2 10.244.2.12; pod n2 web3 10.244.2.13
  pod n1 names 10.244.1.53
  : >/var/log/cluster-dns.log
  on names dnsmasq --no-resolv --no-hosts --log-facility=/var/log/cluster-dns.log --log-queries --pid-file=/run/cluster-dns.pid \
    --local=/cluster.local/ --local=/example/ --host-record=shop.default.svc.cluster.local,10.96.0.20 --host-record=api.bkash.example,198.51.100.90
  service names 10.96.0.10:53 10.244.1.53:53
  service shop 10.96.0.20:80 10.244.1.11:8080 10.244.2.12:8080 10.244.2.13:8080
  sleep 0.6
  cat <<'MAP'
node n1 10.0.0.11: client 10.244.1.50, web1 10.244.1.11, names 10.244.1.53
node n2 10.0.0.12: web2 10.244.2.12, web3 10.244.2.13
service "shop" 10.96.0.20:80 --> web1, web2, web3 (port 8080)
MAP
}
# gone <pod>: the pod is dead and its address with it
gone() { local p; p=$(ip netns pids "$1"); [ -z "$p" ] || kill $p; ip netns del "$1"; rm -rf /etc/netns/$1; sleep 0.2; }

# a rented network (VPC) with a public and a private room, an internet gateway, a NAT machine, and a second VPC beside it
_plan_cloud() {
  _new vpc igw nat site db vpc2 reports; _internet igw wan; _home
  _switch room; _plug room vpc priv 02:00:00:00:09:02 10.20.2.1/24; _plug room db eth0 02:00:00:00:09:60 10.20.2.60/24
  _switch front; _plug front vpc pub 02:00:00:00:09:01 10.20.1.1/24
  _plug front site eth0 02:00:00:00:09:80 10.20.1.80/24; _plug front nat eth0 02:00:00:00:09:05 10.20.1.5/24
  _wire vpc igw 02:00:00:00:09:11 igw vpc 02:00:00:00:09:12; ip -n vpc addr add 169.254.1.1/30 dev igw; ip -n igw addr add 169.254.1.2/30 dev vpc
  _wire vpc peer 02:00:00:00:09:21 vpc2 peer 02:00:00:00:09:22; ip -n vpc addr add 169.254.2.1/30 dev peer; ip -n vpc2 addr add 169.254.2.2/30 dev peer
  _wire vpc2 priv 02:00:00:00:09:31 reports eth0 02:00:00:00:09:40; ip -n vpc2 addr add 10.30.1.1/24 dev priv; ip -n reports addr add 10.30.1.10/24 dev eth0
  _gate 10.20.1.1 site nat; _gate 10.20.2.1 db; _gate 10.30.1.1 reports
  local m; for m in vpc vpc2 nat igw; do on $m sysctl -qw net.ipv4.ip_forward=1 net.ipv4.conf.all.send_redirects=0 net.ipv4.conf.all.rp_filter=0; done
  on nat sysctl -qw net.ipv4.conf.eth0.send_redirects=0; on vpc sysctl -qw net.ipv4.conf.pub.send_redirects=0
  ip -n igw route add 10.20.0.0/16 via 169.254.1.1
  ip -n igw addr add 203.0.113.80/24 dev wan; ip -n igw addr add 203.0.113.5/24 dev wan
  on igw nft -f - <<'NFT'
table ip gateway {
  chain in  { type nat hook prerouting priority dstnat; ip daddr 203.0.113.80 dnat to 10.20.1.80; ip daddr 203.0.113.5 dnat to 10.20.1.5
  }
  chain out { type nat hook postrouting priority srcnat; ip saddr 10.20.1.80 oifname "wan" snat to 203.0.113.80; ip saddr 10.20.1.5 oifname "wan" snat to 203.0.113.5
  }
  chain f   { type filter hook forward priority filter; iifname "vpc" ip saddr != { 10.20.1.80, 10.20.1.5 } drop
  }
}
NFT
  on nat nft 'table ip nat { chain o { type nat hook postrouting priority srcnat; oifname "eth0" masquerade; }; }'
  ip -n vpc rule add iif pub lookup 101; ip -n vpc rule add iif priv lookup 102; ip -n vpc2 rule add iif priv lookup 103
  : >/etc/lab/tables
  cloudroute public 10.20.0.0/16 local; cloudroute public 0.0.0.0/0 igw; cloudroute private 10.20.0.0/16 local; cloudroute reports 10.30.0.0/16 local
  _says site 80 "Order online"; _says db 5432 "orders: 214"; sleep 0.5
  cat <<'MAP'
VPC 10.20.0.0/16   public  10.20.1.0/24: site .80 (public address 203.0.113.80), nat .5 (public address 203.0.113.5)
                   private 10.20.2.0/24: db .60 (port 5432)
VPC 10.30.0.0/16   reports 10.30.1.10
MAP
}
# cloudroute <public|private|reports> <network> <local|igw|nat|peer|none>: one line of a route table. cloudroute alone shows them all
cloudroute() {
  local r=vpc t via
  [ -n "$1" ] || { sort -s -k1,1 /etc/lab/tables | awk '{printf "%-8s %-14s %s\n", $1, $2, $3}'; return; }
  case "$1" in public) t=101;; private) t=102;; reports) t=103; r=vpc2;; esac
  grep -v "^$1 $2 " /etc/lab/tables >/tmp/tables; [ "$3" = none ] || echo "$1 $2 $3" >>/tmp/tables; cp /tmp/tables /etc/lab/tables
  if [ "$3" = local ]; then
    if [ $r = vpc ]; then ip -n vpc route add 10.20.1.0/24 dev pub table $t; ip -n vpc route add 10.20.2.0/24 dev priv table $t; else ip -n vpc2 route add 10.30.1.0/24 dev priv table $t; fi; return
  fi
  case "$3" in igw) via="169.254.1.2 dev igw";; nat) via="10.20.1.5 dev pub";; peer) [ $r = vpc ] && via="169.254.2.2 dev peer" || via="169.254.2.1 dev peer";; none) ip -n $r route del "$2" table $t; return;; esac
  ip -n $r route replace "$2" via $via table $t
}

# Friday evening: one line of 10 Mbps for the card machine (counter), the calls (laptop) and forty guests
_plan_friday() {
  _plan_shop >/dev/null; _new guest; _plug sw guest eth0 02:00:00:00:01:50 192.168.1.50/24; _gate 192.168.1.1 guest
  on router tc qdisc replace dev wan root tbf rate 10mbit burst 16kb limit 300kb
  on web iperf3 -s -p 5202 -D >/dev/null 2>&1
  cat >/etc/lab/bank.py <<'CODE'
import http.server

class Bank(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        self.send_response(200); self.end_headers(); self.wfile.write(b"paid\n")
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer(("", 9000), Bank).serve_forever()
CODE
  (on web python3 /etc/lab/bank.py >/dev/null 2>&1 &); head -c 60000 /dev/zero | tr '\0' x >/tmp/receipt; sleep 0.5
  local m; for m in counter laptop guest; do on $m ping -c 1 -W 1 198.51.100.80 >/dev/null; done
  echo "The shop's line carries 10 Mbps upwards. counter: the card machine. laptop: calls. guest: forty phones, uploading videos."
}
# crowded <seconds>: the guests upload over forty conversations at once
crowded() { (on guest iperf3 -c 198.51.100.80 -p 5202 -P 40 -t "$1" >/dev/null 2>&1 &); sleep 3; }
# pay: the card machine sends one payment (60 KB with the signature) to the bank. How long does the customer wait?
pay() { on counter curl -s -o /dev/null -m 20 -w '%{time_total}' --data-binary @/tmp/receipt http://198.51.100.80:9000/ | awk '{printf "paid after %.1f seconds\n", $1}'; }

# an app in Dhaka and its database 40 milliseconds away (there and back)
_plan_apart() {
  _switch lan; _new app db
  _plug lan app eth0 02:00:00:00:01:10 10.0.0.10/24; _plug lan db eth0 02:00:00:00:01:60 10.0.0.60/24
  on db tc qdisc add dev eth0 root netem delay 40ms limit 10000
  cat >/etc/lab/db.py <<'CODE'
import socketserver

class Line(socketserver.StreamRequestHandler):
    def handle(self):
        for line in self.rfile:                      # one question on every line
            ids = line.decode().split()[1].split(",")
            self.wfile.write((" ".join(f"order{i}:ok" for i in ids) + "\n").encode())

class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True; request_queue_size = 128

Server(("", 5432), Line).serve_forever()
CODE
  (on db python3 /etc/lab/db.py >/dev/null 2>&1 &); on db iperf3 -s -D >/dev/null 2>&1; sleep 0.5; on app ping -c 1 10.0.0.60 >/dev/null
  echo "app 10.0.0.10 --- 40 ms there and back --- db 10.0.0.60 (port 5432: ask \"get 7\" or \"get 7,8,9\")"
}

# the shop, with a website that is slow for a few visitors, and a line that has short rushes
_plan_watch() {
  _plan_shop >/dev/null; on web nginx -c /etc/lab/nginx.conf -s stop 2>/dev/null; sleep 0.3
  cat >/etc/lab/uneven.py <<'CODE'
import http.server
import itertools
import time

turn = itertools.count(1)

class Page(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        n = next(turn)
        time.sleep(0.9 if n % 25 == 0 else 0.01)     # one visitor in 25 waits
        self.send_response(200); self.end_headers(); self.wfile.write(b"menu\n")
    def log_message(self, *a): pass

http.server.ThreadingHTTPServer(("", 80), Page).serve_forever()
CODE
  (on web python3 /etc/lab/uneven.py >/dev/null 2>&1 &); sleep 0.5
  on router tc qdisc add dev wan root tbf rate 20mbit burst 16kb limit 60kb
  (on web nc -luk 9999 >/dev/null 2>&1 &)
  echo "the shop. Its line carries 20 Mbps upwards. The website on web is slow for some visitors."
}
# rushes <times>: every 2 seconds the camera sends a clip, as fast as it can (0.2 seconds at 60 Mbps)
rushes() {
  (on kitchen python3 -c 'import socket, sys, time
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
for _ in range(int(sys.argv[1])):
    begin = time.time()
    for n in range(1250):
        s.sendto(bytes(1172), ("198.51.100.80", 9999))
        time.sleep(max(0, begin + n * 0.00016 - time.time()))
    time.sleep(max(0, begin + 2 - time.time()))' "$1" >/dev/null 2>&1 &)
}

# compile <file.c>: turn a small C program into eBPF. attach <machine> <card> <file.o>, detach <machine> <card>
compile() { bpf-gcc -O2 -gbtf -mcpu=v3 -isystem /usr/include -isystem "/usr/include/$(uname -m)-linux-gnu" -c "$1" -o "${1%.c}.o"; }
attach() { ip -n "$1" link set dev "$2" xdp obj "$3" sec xdp 2>&1 | grep -v 'missing .BTF.ext'; }
detach() { ip -n "$1" link set dev "$2" xdp off; }
# counted <map>: the addresses in this map of an eBPF program, with their numbers
counted() {
  bpftool -j map dump name "$1" | python3 -c 'import json, socket, struct, sys
rows = [(r["formatted"]["value"], r["formatted"]["key"]) if "formatted" in r else (r["value"], r["key"]) for r in json.load(sys.stdin)]
for value, key in sorted(rows, reverse=True): print(f"{socket.inet_ntoa(struct.pack("=I", key)):<16}{value}")'
}

# --- Part 9 ---

# two rooms and a box between them. The box has two cards, and its kernel has been told to do nothing at all
_plan_bench() {
  _new counter box server
  _wire counter eth0 02:00:00:00:01:10 box lan 02:00:00:00:01:01
  _wire server eth0 02:00:00:00:09:80 box far 02:00:00:00:09:01
  on box sysctl -qw net.ipv4.ip_forward=0 net.ipv4.conf.all.arp_ignore=8 net.ipv4.icmp_echo_ignore_all=1
  ip -n counter addr add 192.168.1.10/24 dev eth0; ip -n counter route add default via 192.168.1.1
  ip -n server addr add 10.9.0.80/24 dev eth0; ip -n server route add default via 10.9.0.1
  _says server 80 "hello from the other room"; sleep 0.5
  echo "counter 192.168.1.10 --- [lan] box [far] --- server 10.9.0.80"
  echo "The box has two cards, no address, and forwards nothing. The router is for you to write."
}

# the shop with a new router, straight from its carton. The provider's line is plugged in
_plan_blank() {
  _switch sw; _new counter kitchen camera router
  _plug sw counter eth0 02:00:00:00:01:10
  _plug sw kitchen eth0 02:00:00:00:01:11
  _plug sw camera eth0 02:00:00:00:01:90
  _plug sw router lan 02:00:00:00:01:01
  _internet; _camera
  local m; for m in counter kitchen camera; do mkdir -p /etc/netns/$m; echo "# nothing yet" >/etc/netns/$m/resolv.conf; done
  rm -rf /etc/router; mkdir -p /etc/router; restart router
  cat <<'MAP'
counter, kitchen, camera --- sw --- [lan] router [wan] --- isp 203.0.113.1 --- web, dns
Nobody has an address. The provider's paper says: yours is 203.0.113.10/24, the way out is 203.0.113.1, names at 198.51.100.53
MAP
}
# restart <machine>: load shedding. Everything that lived only in its memory is gone. Then /etc/<machine>/start runs, if there is one
restart() {
  local m=$1 c p; p="$(ip netns pids "$m") $(cat /run/$m.pid 2>/dev/null)"; kill -9 $p 2>/dev/null; rm -f /run/$m.pid; sleep 0.2
  on "$m" nft flush ruleset; on "$m" sysctl -qw net.ipv4.ip_forward=0
  for c in lan wan; do ip -n "$m" addr flush dev $c; ip -n "$m" link set $c down; done
  [ ! -x "/etc/$m/start" ] || on "$m" "/etc/$m/start"
}

# the company: two floors, two routers, two providers, a branch in Chattogram. "bare" is how it looked before the plan:
# one room for everybody, one router at work, the second still in its box (plugged in, no settings)
_plan_bare() {
  _office ground upper; _routers r1 r2 isp1 isp2 big ctg; _new counter manager db camera guest attic karim web dns
  _plug ground counter eth0 02:00:00:00:01:10 192.168.1.10/24
  _plug ground db eth0 02:00:00:00:01:60 192.168.1.60/24
  _plug ground camera eth0 02:00:00:00:01:90 192.168.1.90/24
  _plug upper manager eth0 02:00:00:00:01:20 192.168.1.20/24
  _plug upper guest eth0 02:00:00:00:01:50 192.168.1.50/24
  _plug upper attic eth0 02:00:00:00:01:77 192.168.1.77/24
  _plug ground r1 lan 02:00:00:00:01:01 192.168.1.1/24
  _plug upper r2 lan 02:00:00:00:01:02
  _join ground upper 100mbit
  _line r1 203.0.113.10/24 isp1 203.0.113.1/24 50mbit 2ms
  _line r2 192.0.2.10/25 isp2 192.0.2.1/25 20mbit 5ms
  _line isp1 10.99.1.1/30 big 10.99.1.2/30 1000mbit 2ms
  _line isp2 10.99.2.1/30 big 10.99.2.2/30 1000mbit 2ms
  _line ctg 192.0.2.130/25 big 192.0.2.129/25 20mbit 5ms
  _house ctg 10.47.17.1/24 karim 10.47.17.10/24
  _switch dc; _plug dc big dc 02:00:00:00:03:01 198.51.100.1/24
  _plug dc web eth0 02:00:00:00:03:80 198.51.100.80/24; _plug dc dns eth0 02:00:00:00:03:53 198.51.100.53/24
  local m; for m in web dns; do ip -n $m route add default via 198.51.100.1; done
  ip -n isp1 route add default via 10.99.1.2; ip -n isp2 route add default via 10.99.2.2; ip -n ctg route add default via 192.0.2.129
  ip -n big route add 203.0.113.0/24 via 10.99.1.1; ip -n big route add 192.0.2.0/25 via 10.99.2.1
  ip -n r1 route add default via 203.0.113.1; ip -n r2 route add default via 192.0.2.1
  on r1 nft 'table ip nat { chain out { type nat hook postrouting priority srcnat; oifname "isp1" masquerade; }; }'
  on ctg nft 'table ip nat { chain out { type nat hook postrouting priority srcnat; oifname "big" masquerade; }; }'
  on big nft 'table ip rules { chain f { type filter hook forward priority 0; ip saddr { 10.0.0.0/8, 192.168.0.0/16 } drop; ip daddr { 10.0.0.0/8, 192.168.0.0/16 } reject; }; }'
  _gate 192.168.1.1 counter db camera manager guest attic; _dns karim ctg r1 r2 web
  on dns dnsmasq --no-resolv --no-hosts --log-facility=/var/log/dns.log --pid-file=/run/dns.pid --host-record=rinacafe.example,198.51.100.80 --local=/example/ --local-ttl=300
  _web; rm -rf /etc/company /run/company; mkdir -p /etc/company /run/company
  _says counter 8000 "the shared folder of the office"; _says manager 8000 "the papers of the manager"; _says db 5432 "today: 214 orders"
  _says camera 8080 "camera 1: the cash desk"; _says attic 8080 "recorder: 90 days of film, no password"; _says guest 8000 "a phone"; _says karim 8000 "the folder of Chattogram"
  sleep 0.8
  cat <<'MAP'
ground   counter, db, camera, and router r1 --- isp1 (50 Mbps) ---\
  |      (one cable)                                               big --- web, dns, and ctg (Chattogram) --- karim
upper    manager, guest, and router r2 ------- isp2 (20 Mbps) ---/
MAP
}

# matrix: everybody knocks at everybody's door, and we write down who opens
matrix() {
  local from to n; rm -rf /tmp/matrix; mkdir -p /tmp/matrix
  local -A room=([counter]=office [db]=servers [camera]=things [guest]=guests [karim]=ctg [web]=internet) port=([counter]=8000 [db]=5432 [camera]=8080 [guest]=8000 [karim]=8000 [web]=80) at
  for to in counter db camera guest karim; do at[$to]=$(ip -n $to -4 -o addr show dev eth0 | awk '{sub(/\/.*/, "", $4); print $4; exit}'); done; at[web]=198.51.100.80
  for from in counter db camera guest karim; do for to in counter db camera guest karim web; do
    [ $from = $to ] || (on $from curl -s -m 1.5 -o /dev/null "http://${at[$to]}:${port[$to]}/" && echo yes >/tmp/matrix/$from-$to || echo - >/tmp/matrix/$from-$to) &
  done; done; wait
  printf '%-9s' "from"; for to in counter db camera guest karim web; do printf '%-9s' ${room[$to]}; done | sed 's/ *$//'; echo
  for from in counter db camera guest karim; do
    printf '%-9s' ${room[$from]}; for to in counter db camera guest karim web; do [ $from = $to ] && n=. || n=$(cat /tmp/matrix/$from-$to); printf '%-9s' $n; done | sed 's/ *$//'; echo
  done
}

# the settings of the company, written from one plan
_company_files() {
  mkdir -p /etc/company /run/company
  cat >/etc/company/company.plan <<'PLAN'
# room <name> <VLAN> <network> <what it is for>
room office   10  10.47.1.0/24   counters and desks
room servers  20  10.47.2.0/24   the order database
room guests   30  10.47.4.0/23   phones of the customers
room things   40  10.47.3.0/24   cameras and the recorder
room ctg      -   10.47.17.0/24  Chattogram, behind the tunnel

# host <name> <room> <last number> <MAC>: always the same address
host db      servers  60  02:00:00:00:01:60
host camera  things   90  02:00:00:00:01:90
host attic   things   77  02:00:00:00:01:77

# allow <from> <to> <port, or any>. What is not here is forbidden
allow office  servers   5432
allow office  things    8080
allow ctg     servers   5432
allow office  internet  any
allow servers internet  any
allow guests  internet  any
PLAN
  cat >/etc/company/make.py <<'CODE'
import ipaddress
import pathlib
import sys

plan = pathlib.Path(sys.argv[1])
rooms, hosts, allowed = {}, [], []
for line in plan.read_text().splitlines():
    word, *rest = line.split() or ["#"]
    if word == "room":
        rooms[rest[0]] = (rest[1], ipaddress.ip_network(rest[2]))
    elif word == "host":
        hosts.append(rest)
    elif word == "allow":
        allowed.append(rest)

local = {name: (vlan, net) for name, (vlan, net) in rooms.items() if vlan != "-"}
card = {name: f"lan.{vlan}" for name, (vlan, net) in local.items()} | {"ctg": "wg0"}
note = f"# written by make.py from {plan.name}. Do not edit: change the plan and run it again\n"

def rules(line):
    text = [note + "flush ruleset", "table ip company {", "  chain through {",
            "    type filter hook forward priority filter; policy drop;",
            "    ct state established,related accept"]
    for source, target, port in allowed:
        door = "" if port == "any" else f" tcp dport {port}"
        way_out = line if target == "internet" else card[target]
        text.append(f'    iifname "{card[source]}" oifname "{way_out}"{door} accept')
    text += ["    counter", "  }", "  chain inside {",
             "    type filter hook input priority filter; policy drop;",
             '    ct state established,related accept', '    iifname "lo" accept',
             "    ip protocol { icmp, vrrp } accept",
             '    iifname "lan.*" udp dport { 53, 67 } accept', '    iifname "lan.*" tcp dport 53 accept', "  }",
             "  chain out {", "    type nat hook postrouting priority srcnat;",
             f'    oifname "{line}" masquerade', "  }", "}"]
    return text

def names(first):
    text = [note + "no-resolv", "no-hosts", "server=198.51.100.53", "local=/rina.internal/", "dhcp-sequential-ip", "no-ping", "except-interface=wg0"]
    for name, (vlan, net) in local.items():
        text += [f"dhcp-range=set:{name},{net[first]},{net[first + 49]},{net.netmask},12h",
                 f"dhcp-option=tag:{name},option:router,{net[1]}", f"dhcp-option=tag:{name},option:dns-server,{net[1]}"]
    for name, room, number, mac in hosts:
        address = local[room][1][int(number)]
        text += [f"dhcp-host={mac},{address}", f"host-record={name}.rina.internal,{address}"]
    return text

def vrrp(line, priority):
    text = [note + "global_defs {", "  script_user root", "  enable_script_security", "}",
            "vrrp_script line {", '  script "/usr/bin/ping -c 1 -W 1 198.51.100.1"', "  interval 1", "  fall 2", "  rise 2", "  weight -50", "}",
            "vrrp_instance company {", "  interface lan.10", "  virtual_router_id 47", f"  priority {priority}", "  advert_int 1", "  virtual_ipaddress {"]
    text += [f"    {net[1]}/{net.prefixlen} dev {card[name]}" for name, (vlan, net) in local.items()]
    return text + ["  }", "  track_script {", "    line", "  }",
                   '  notify_master "/etc/company/vpn.sh up"', '  notify_backup "/etc/company/vpn.sh down"', '  notify_fault "/etc/company/vpn.sh down"', "}"]

for router, line, own, priority, first in (("r1", "isp1", 2, 150, 100), ("r2", "isp2", 3, 120, 150)):
    folder = plan.parent / router
    folder.mkdir(exist_ok=True)
    cards = [f"{vlan} {net[own]}/{net.prefixlen}" for vlan, net in local.values()]
    for file, text in (("cards", cards), ("rules.nft", rules(line)), ("names.conf", names(first)), ("vrrp.conf", vrrp(line, priority))):
        (folder / file).write_text("\n".join(text) + "\n")
print(f"{len(local)} rooms, {len(allowed)} permissions, written for r1 and r2")
CODE
  cat >/etc/company/apply.sh <<'CODE'
#!/bin/bash
# apply.sh <router>: put the files of /etc/company/<router> to work on that router
set -e
dir=/etc/company/$1; run=/run/company/$1
on() { ip netns exec "$@"; }
stop() { [ -f $1 ] || return 0; local p=$(cat $1); kill $p 2>/dev/null || return 0; for i in $(seq 50); do kill -0 $p 2>/dev/null || return 0; sleep 0.1; done; }

on $1 nft -c -f $dir/rules.nft                      # only checks. A mistake stops us here, and nothing has changed
on $1 nft -f $dir/rules.nft                         # the guard first, the doors later
ip -n $1 addr flush dev lan
while read vlan address; do
  ip -n $1 link add link lan name lan.$vlan type vlan id $vlan 2>/dev/null || true
  ip -n $1 addr replace $address dev lan.$vlan; ip -n $1 link set lan.$vlan up
done <$dir/cards
stop $run.names; stop $run.vrrp                     # the old ones say goodbye before the new ones start
on $1 dnsmasq --conf-file=$dir/names.conf --dhcp-leasefile=$run.leases --pid-file=$run.names --log-facility=/var/log/$1.names.log
on $1 keepalived -f $dir/vrrp.conf -p $run.vrrp -r $run.vrrp2 -l -g /var/log/$1.vrrp.log
CODE
  cat >/etc/company/verify.py <<'CODE'
import pathlib
import sys

DOORS = {"office": "8000", "servers": "5432", "things": "8080", "guests": "8000", "ctg": "8000", "internet": "80"}
allowed = {}
for line in pathlib.Path(sys.argv[1]).read_text().splitlines():
    if line.startswith("allow "):
        source, target, port = line.split()[1:4]
        allowed.setdefault((source, target), set()).add(port)

head, *rows = [line.split() for line in sys.stdin]
wrong = 0
for source, *answers in rows:
    for target, answer in zip(head[1:], answers):
        if (source, target) == ("ctg", "internet"):
            continue  # Chattogram has a line of its own
        planned = "yes" if allowed.get((source, target), set()) & {"any", DOORS[target]} else "-"
        if answer not in (planned, "."):
            wrong += 1
            print(f"{source} -> {target}: the plan says {planned}, the network says {answer}")
print(f"{wrong} differences between the plan and the network")
CODE
  cat >/etc/company/vpn.sh <<'CODE'
#!/bin/bash
# vpn.sh up|down: only the router that is chief holds the tunnel to Chattogram
ip link del wg0 2>/dev/null
[ "$1" = up ] || exit 0
ip link add wg0 type wireguard
/usr/local/bin/wg setconf wg0 /etc/company/vpn.conf
ip addr add 10.47.255.1/30 dev wg0
ip link set wg0 mtu 1420 up
ip route replace 10.47.17.0/24 dev wg0
CODE
  chmod +x /etc/company/*.sh
}
# paint: the ports of the two switches, room by room
paint() {
  access ground counter 10; access upper manager 10
  access ground db 20; access upper guest 30
  access ground camera 40; access upper attic 40
  trunk ground upper 10 20 30 40; trunk upper ground 10 20 30 40
  trunk ground r1 10 20 30 40; trunk upper r2 10 20 30 40
}
# vpnkeys: one pair of keys for Dhaka (both routers carry it) and one for Chattogram, whose end is started here
vpnkeys() {
  mkdir -p /etc/wg; keys dhaka ctg
  printf '%s\n' "[Interface]" "PrivateKey = $(cat /etc/wg/dhaka.key)" "[Peer]" "PublicKey = $(cat /etc/wg/ctg.pub)" "Endpoint = 192.0.2.130:51820" "AllowedIPs = 10.47.17.0/24, 10.47.255.2/32" "PersistentKeepalive = 5" >/etc/company/vpn.conf
  printf '%s\n' "[Interface]" "PrivateKey = SECRET(ctg)" "ListenPort = 51820" "[Peer]" "PublicKey = PUBLIC(dhaka)" "AllowedIPs = 10.47.0.0/20, 10.47.255.1/32" >/tmp/ctg.conf
  tunnel ctg 10.47.255.2/30 /tmp/ctg.conf
}
# chief: which router has the address of the gateway right now?
chief() { local r; for r in r1 r2; do ip -n $r addr show dev lan.10 2>/dev/null | grep -q '10.47.1.1/' && echo -n "$r "; done; echo; }
waitchief() { local i; for i in $(seq 100); do [ "$(chief)" = "$1 " ] && break; sleep 0.1; done; sleep 1; }  # one more second, for everybody to hear it
# falls <r1|r2>: this router loses its power. rises <r1|r2>: it gets it back, and starts from its files
falls() {
  local r=$1 p; p=$(ip netns pids $r); kill -9 $p $(cat /run/company/$r.names) 2>/dev/null; rm -f /run/company/$r.names /run/company/$r.vrrp*; ip -n $r link set lan down; ip -n $r link set isp${r#r} down
  on $r nft flush ruleset; ip -n $r link del wg0 2>/dev/null; for p in 10 20 30 40; do ip -n $r link del lan.$p 2>/dev/null; done
}
rises() { local r=$1; ip -n $r link set lan up; ip -n $r link set isp${r#r} up; [ $r = r1 ] && ip -n r1 route add default via 203.0.113.1 || ip -n r2 route add default via 192.0.2.1; /etc/company/apply.sh $r; }
# outage <machine> <url> <seconds>: ask five times a second, and say how long nobody answered
outage() {
  on "$1" python3 - "$2" "$3" <<'CODE'
import subprocess
import sys
import time

begin, last, worst = time.time(), time.time(), 0
while time.time() - begin < float(sys.argv[2]):
    if subprocess.run(["curl", "-s", "-m", "0.4", "-o", "/dev/null", sys.argv[1]]).returncode == 0:
        worst, last = max(worst, time.time() - last), time.time()
    time.sleep(0.1)
worst = max(worst, time.time() - last)
print("nobody noticed" if worst < 1 else f"silence of {worst:.0f} seconds")
CODE
}
# the company in the morning after the move: new rooms, one router, and no tunnel yet
_plan_moved() {
  _plan_bare >/dev/null; _company_files; rm /etc/company/vpn.sh; paint
  python3 /etc/company/make.py /etc/company/company.plan >/dev/null
  /etc/company/apply.sh r1; waitchief r1
  local m; for m in counter manager db camera attic guest; do dhcp $m >/dev/null & done; wait
  echo "four rooms, and r1 is the gateway of all of them. r2 is plugged in and has no settings. Chattogram is still outside."
}
_plan_company() {
  _plan_bare >/dev/null; _company_files; paint; vpnkeys
  python3 /etc/company/make.py /etc/company/company.plan >/dev/null
  /etc/company/apply.sh r1; waitchief r1
  local m; for m in counter manager db camera attic guest; do dhcp $m >/dev/null & done; wait
  /etc/company/apply.sh r2; sleep 0.5
  for m in $(seq 40); do on karim curl -s -m 0.5 -o /dev/null http://10.47.2.60:5432/ && break; sleep 0.1; done
  cat <<'MAP'
office   VLAN 10  10.47.1.0/24    counter, manager        r1 --- isp1 (50 Mbps)
servers  VLAN 20  10.47.2.0/24    db .60 (port 5432)      r2 --- isp2 (20 Mbps)
guests   VLAN 30  10.47.4.0/23    guest                   the gateway of every room is .1, r1 or r2
things   VLAN 40  10.47.3.0/24    camera .90, attic .77   ctg 10.47.17.0/24 karim, through a tunnel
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

# Broken shops for the review of Part 2. The same rule: solve first, read later!
_plan_case7() {
  _plan_rooms >/dev/null
  ip -n kitchen addr flush dev eth0; ip -n kitchen addr add 192.168.1.60/26 dev eth0
  echo "Case 7. Kitchen: a new screen, cable and card are fine, but it reaches nobody."
}
_plan_case8() {
  _plan_shop >/dev/null
  _new godown; _wire godown eth0 02:00:00:00:07:10 router store 02:00:00:00:01:05
  ip -n godown addr add 192.168.2.10/24 dev eth0; ip -n router addr add 192.168.2.1/24 dev store; _gate 192.168.2.1 godown
  on router nft -f - <<'NFT'
flush chain ip nat out
add rule ip nat out ip saddr 192.168.1.0/24 oifname "wan" masquerade
NFT
  echo "Case 8. Godown (192.168.2.10): orders reach the kitchen, no website opens."
}
_plan_case9() {
  _plan_dhcp >/dev/null
  dhcp counter >/dev/null
  sed -i 's/198.51.100.53/192.168.1.1/' /etc/lab/dhcp.conf; dhcpd
  dhcp laptop >/dev/null
  echo "Case 9. Whoever has restarted since last night opens no website. Counter, never restarted, is fine."
}
_plan_case10() {
  _plan_branch >/dev/null; ip -n router route add 10.47.1.128/26 via 203.0.113.1
  echo "Case 10. Head office cannot reach Karim (10.47.1.130). His guest room and kitchen answer."
}
_plan_case11() {
  _plan_camera >/dev/null
  on router nft -f - <<'NFT'
add chain ip nat in { type nat hook prerouting priority dstnat; }
add rule ip nat in iifname "wan" tcp dport 8080 dnat to 192.168.1.90
NFT
  ip -n camera addr flush dev eth0; ip -n camera addr add 192.168.1.104/24 dev eth0; ip -n camera route add default via 192.168.1.1
  echo "Case 11. Home: the camera page (203.0.113.10:8080) is gone since last night's power cut."
}
_plan_case12() {
  _plan_six >/dev/null; sed -i 's/::80 rina/::99 rina/' /etc/lab/names; kill -HUP "$(cat /run/dns.pid)"; sleep 0.3
  echo "Case 12. Laptop: our site opens at once in one program, after a long pause in another."
}

# Broken shops for the review of Part 3. You know the rule by now.
_plan_case13() {
  _plan_shop >/dev/null
  (ip netns exec kitchen nc -lk 127.0.0.1 9000 >/tmp/kitchen-orders 2>/dev/null &); sleep 0.3
  echo "Case 13. Counter: no order reaches the kitchen (port 9000) since its program was installed again."
}
_plan_case14() { _plan_shop >/dev/null; pkill -STOP -f 'nginx: worker'; echo "Case 14. Everybody: ping answers, the website opens for ever and never arrives."; }
_plan_case15() {
  _plan_shop >/dev/null
  on counter sh -c 'echo "50000 50009" >/proc/sys/net/ipv4/ip_local_port_range'
  cat >/tmp/loyalty-points.py <<'CODE'
import socket, time
lines = [socket.create_connection(("198.51.100.80", 80)) for _ in range(10)]
time.sleep(600)
CODE
  (ip netns exec counter python3 /tmp/loyalty-points.py >/dev/null 2>&1 &); sleep 0.6
  echo "Case 15. Counter: our site does not open, with a strange message. The laptop beside it is fine."
}
_plan_case16() { _plan_shop >/dev/null; on sw tc qdisc add dev laptop root netem loss 25%; echo "Case 16. Laptop: everything opens, but in jerks. Others are fine."; }
_plan_case17() {
  _plan_shop >/dev/null
  on router tc qdisc add dev wan root tbf rate 10mbit burst 16kb limit 600kb
  on web iperf3 -s -D >/dev/null; sleep 0.3
  (ip netns exec kitchen iperf3 -c 198.51.100.80 -t 600 >/dev/null 2>&1 &); sleep 2
  echo "Case 17. Laptop: video calls break up every night at nine. Nothing is lost, nothing is down."
}
_plan_case18() {
  _plan_quic >/dev/null
  on router nft -f - <<'NFT'
table inet guard {
  chain through {
    type filter hook forward priority filter
    udp dport 443 drop
  }
}
NFT
  echo "Case 18. Laptop: one app never reaches our site (try: curl --http3-only https://rinacafe.example/). The browser is fine."
}

# Broken shops for the review of Part 4.
_plan_case19() {
  _plan_names >/dev/null
  sed -i 's/^www .*/www    CNAME  rinacafe.oldhost.example./' /etc/names/oldhost.zone; publish oldhost
  echo "Case 19. Customers: www.rinacafe.example does not open. Without www it does."
}
_plan_case20() {
  _plan_certs >/dev/null
  issue rinacafe.example,www.rinacafe.example -90 -1; cat /etc/certs/issuer.crt >>/etc/certs/site.crt
  on web nginx -c /etc/lab/nginx.conf -s reload 2>/dev/null; sleep 0.4
  issue rinacafe.example,www.rinacafe.example -1 89; cat /etc/certs/issuer.crt >>/etc/certs/site.crt
  echo "Case 20. Everybody: a red page since this morning. The certificate file was renewed last night."
}
_shopfront() {  # _shopfront <what nginx should do for a visitor>
  cat >/etc/lab/front.conf <<CONF
pid /run/nginx/front.pid;
events {}
http {
  access_log /var/log/nginx/shop.log;
  upstream kitchens { server 198.51.100.81:3000; server 198.51.100.82:3000; server 198.51.100.83:3000; }
  server {
    listen 80; listen 443 ssl;
    server_name rinacafe.example;
    ssl_certificate /etc/lab/web.crt; ssl_certificate_key /etc/lab/web.key;
    location / {
      $1
    }
  }
}
CONF
  front
}
# _program <machine> <port> <price of tea> [only-https]
_program() {
  cat >/tmp/shop-program.py <<'CODE'
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class Shop(BaseHTTPRequestHandler):
    def do_GET(self):
        locked = self.headers.get("X-Forwarded-Proto") == "https"
        redirect = "only-https" in sys.argv and not locked
        body = b"" if redirect else f"tea {sys.argv[2]}\n".encode()
        self.send_response(301 if redirect else 200)
        if redirect:
            self.send_header("Location", "https://rinacafe.example" + self.path)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("", int(sys.argv[1])), Shop).serve_forever()
CODE
  local machine=$1; shift
  (ip netns exec "$machine" python3 /tmp/shop-program.py "$@" >/dev/null 2>&1 &); sleep 0.4
}
_plan_case21() {
  _plan_front >/dev/null; _program web 3001 25; _shopfront 'proxy_pass http://127.0.0.1:3000;'
  echo "Case 21. Everybody: 502 Bad Gateway since last night's update. Restarting nginx did not help."
}
_plan_case22() {
  _plan_farm >/dev/null; _program app1 3000 25; _program app2 3000 20; _program app3 3000 25
  _shopfront 'proxy_pass http://kitchens;'
  echo "Case 22. Customers: the price of tea is 25, then 20, then 25 again, on the same page."
}
_plan_case23() {
  _plan_cdn >/dev/null; mkdir -p /srv/shop; echo "tea 20" >/srv/shop/menu; _shopfront 'root /srv/shop;'
  cat >/etc/lab/edge.conf <<'CONF'
pid /run/nginx/edge.pid;
events {}
http {
  access_log off;
  proxy_cache_path /tmp/edge keys_zone=shelf:1m;
  server {
    listen 80;
    location / {
      proxy_pass http://198.51.100.80; proxy_set_header Host $host;
      proxy_cache shelf; proxy_cache_valid 200 1d;
      add_header X-Cache $upstream_cache_status;
    }
  }
}
CONF
  rm -rf /tmp/edge; on edge nginx -e /tmp/edge.err -c /etc/lab/edge.conf; sleep 0.3
  on home curl -s -o /dev/null http://rinacafe.example/menu; echo "tea 25" >/srv/shop/menu
  echo "Case 23. Customers: tea still costs 20 on http://rinacafe.example/menu. In the file on the server it costs 25."
}
_plan_case24() {
  _plan_front >/dev/null; _program web 3000 25 only-https; _shopfront 'proxy_pass http://127.0.0.1:3000;'
  echo "Case 24. Everybody: \"too many redirects\" since the program was told to insist on https."
}

_plan_case25() {
  _plan_stick >/dev/null; _legs; access ground counter 30
  echo "Case 25. Mitu moved her desk to the window this morning. The light of her socket is on, but nothing opens."
}
_plan_case26() {
  _plan_loop >/dev/null; on counter ping -c 1 -W 1 192.168.1.11 >/dev/null
  spare in; on counter arping -q -c 1 -w 1 -I eth0 192.168.1.11
  echo "Case 26. Everybody, both floors: it all stopped in the same second. Somebody was tidying up under the desk."
}
_plan_case27() {
  _office core floor1 floor2; _new counter kitchen
  _plug core counter eth0 02:00:00:00:01:10 192.168.1.10/24; _plug floor1 kitchen eth0 02:00:00:00:01:11 192.168.1.11/24
  ip -n core link set dev br0 address 02:00:00:00:cc:30; ip -n floor1 link set dev br0 address 02:00:00:00:cc:20; ip -n floor2 link set dev br0 address 02:00:00:00:cc:10
  local s; for s in core floor1 floor2; do ip -n $s link set dev br0 type bridge stp_state 1; done
  _join core floor1; _join core floor2 2mbit; _join floor1 floor2 2mbit; settled core floor1 floor2
  echo "Case 27. The kitchen (floor1) copies files from the counter (core) four times slower, since an old switch (floor2) was added for a third floor."
}
_plan_case28() {
  _plan_team >/dev/null; team balance-xor layer2
  local m; for m in nas sw; do on $m tc qdisc replace dev cable2 root netem loss 100%; done
  echo "Case 28. pc2 and pc4 cannot find the backup server (nas, 192.168.1.9). pc1 and pc3 can. All the lights are on."
}
_plan_case29() {
  _plan_stick >/dev/null; _legs
  on router nft 'table inet rooms { chain between { type filter hook forward priority filter; policy drop; ct state established,related accept; iifname { "lan.10", "lan.30" } oifname "wan" accept; iifname "lan.10" oifname "lan.40" accept; }; }'
  _wire ground port7 02:00:00:00:00:77 ground port8 02:00:00:00:00:78
  local x; for x in port7 port8; do ip -n ground link set dev $x master br0; on ground tc qdisc add dev $x root tbf rate 8mbit burst 8k limit 40k; done
  access ground port7 30; access ground port8 40
  ip -n guest addr add 192.168.40.66/24 dev eth0; sleep 1
  echo "Case 29. The rules on the router are right, and still a guest opened the camera's page. The laptop of the guest has a second address now, 192.168.40.66."
}
_plan_case30() {
  _office ground desk; _new counter manager
  _plug ground counter eth0 02:00:00:00:01:10 192.168.1.10/24; _plug desk manager eth0 02:00:00:00:01:20 192.168.1.20/24
  ip -n ground link set dev br0 type bridge stp_state 1; ip -n desk link set dev br0 type bridge stp_state 1
  _join ground desk; on ground bridge link set dev desk guard on; sleep 2.5; settled ground
  echo "Case 30. The manager put a small switch (desk) between the wall and the computer, to get a second socket. Since then the manager has no network at all."
}

_static() { # the three offices with the usual hand-written routes
  ip -n dhaka route add 10.47.1.0/24 via 10.47.255.2; ip -n dhaka route add 10.47.2.0/24 via 10.47.255.6
  ip -n ctg route add 10.47.0.0/24 via 10.47.255.1; ip -n ctg route add 10.47.2.0/24 via 10.47.255.10
  ip -n syl route add 10.47.0.0/24 via 10.47.255.5; ip -n syl route add 10.47.1.0/24 via 10.47.255.9
}
_plan_case31() {
  _plan_branches >/dev/null; _static
  ip -n karim addr add 10.47.1.100/24 dev eth0; ip -n dhaka route add 10.47.1.0/28 via 10.47.255.6; ip -n syl route add blackhole 10.47.1.0/28
  echo "Case 31. From Dhaka (counter) the Chattogram printer (10.47.1.100) answers, but Karim (10.47.1.10), in the same room, does not."
}
_plan_case32() {
  _plan_branches >/dev/null; _static
  ip -n ctg route replace 10.47.2.0/24 via 10.47.255.1; ip -n dhaka route replace 10.47.2.0/24 via 10.47.255.2
  echo "Case 32. Nobody in Dhaka or Chattogram reaches Sylhet (shiuli, 10.47.2.10). The lines to Sylhet are fine."
}
_plan_case33() {
  _plan_pair >/dev/null; on sw nft 'table bridge guard { chain f { type filter hook forward priority 0; ether daddr 01:00:5e:00:00:12 drop; }; }'
  share r1 150; share r2 100; sleep 5
  echo "Case 33. Since the switch got a new rule against \"useless multicast\", connections of the shop break at random. Both routers are healthy."
}
_plan_case34() {
  _plan_branches >/dev/null; _ospf dhaka ctg
  { echo "router ospf"; echo " network 10.47.0.0/16 area 1"; echo " passive-interface lan"; for c in dhaka ctg; do printf 'interface %s\n ip ospf network point-to-point\n ip ospf hello-interval 1\n ip ospf dead-interval 3\n' $c; done; } | speak syl ospfd
  friends dhaka 1; sleep 2
  echo "Case 34. Sylhet got a new router (syl) last night. The lines are up, but Dhaka knows no way to Sylhet."
}
_plan_case35() {
  _plan_twolines >/dev/null; ip -n router route add default via 192.0.2.1 metric 50
  echo "Case 35. The shop pays for 50 Mbps (isp1) and for a small spare line (isp2). Since the spare line was connected, everything is slow."
}
_plan_case36() {
  _plan_world >/dev/null; ip -n shop route del blackhole 198.18.0.0/22 metric 4000; sleep 3
  echo "Case 36. The whole world has lost the shop (198.18.1.80). Inside the shop everything works. Last night somebody tidied up the routes of the shop's router."
}

# Broken shops for the review of Part 7
_plan_case37() {
  _plan_rooms >/dev/null
  on router nft -f - <<'NFT'
table ip rooms {
  chain between {
    type filter hook forward priority filter; policy accept;
    iifname "guest" ip daddr 192.168.1.0/24 counter drop comment "guests stay out of our rooms"
    iifname "guest" ip saddr 192.168.1.130 ip daddr 192.168.1.20 tcp dport 9100 counter accept comment "the accountant may print"
  }
}
NFT
  echo "Case 37. The accountant sits in the guest room today (guest, 192.168.1.130) and must print (192.168.1.20, port 9100). Rafi added a rule for it. Nothing is printed."
}
_plan_case38() {
  _plan_shop >/dev/null
  on router nft -f - <<'NFT'
table inet shop {
  chain between {
    type filter hook forward priority filter; policy drop;
    iifname "lan" ct state established,related counter accept
    iifname "lan" oifname "wan" ct state new counter accept
  }
}
NFT
  echo "Case 38. Last night the firewall on the router was made stricter. Since then no site opens, for anybody. The line of the company is fine."
}
_plan_case39() {
  _plan_shop >/dev/null
  on sw nft -f - <<'NFT'
table bridge inspect {
  set book {
    type ifname . ipv4_addr . ether_addr
    elements = { "router" . 192.168.1.1 . 02:00:00:00:01:01, "counter" . 192.168.1.10 . 02:00:00:00:01:10,
                 "kitchen" . 192.168.1.11 . 02:00:00:00:01:11, "laptop" . 192.168.1.12 . 02:00:00:00:01:12 }
  }
  chain f {
    type filter hook forward priority filter; policy accept;
    ether type arp iifname . arp saddr ip . arp saddr ether != @book counter drop comment "lies"
  }
}
NFT
  ip -n router link set lan address 02:00:00:00:01:99
  local m; for m in counter kitchen laptop router; do ip -n $m neigh flush all; done
  echo "Case 39. The old router died and a new one took its place, with exactly the same settings. Nobody has internet. Counter and kitchen still reach each other."
}
_plan_case40() {
  _plan_front >/dev/null; on web nginx -c /etc/lab/nginx.conf
  on web nft -f - <<'NFT'
table inet patience {
  set tired_of { type ipv4_addr; flags timeout; timeout 1h; }
  set visits { type ipv4_addr; flags dynamic, timeout; timeout 1m; }
  chain in {
    type filter hook input priority filter; policy accept;
    ip saddr @tired_of counter drop
    tcp dport 80 ct state new update @visits { ip saddr limit rate over 30/minute burst 10 packets } add @tired_of { ip saddr } drop
  }
}
NFT
  cat >/etc/lab/order_screen.sh <<'CODE'
while true; do curl -s -m 1 -o /dev/null http://198.51.100.80/; sleep 0.2; done
CODE
  (on kitchen bash /etc/lab/order_screen.sh >/dev/null 2>&1 &); sleep 5
  echo "Case 40. Since the kitchen got a new screen that shows the orders, our own site opens for nobody in the shop. Customers at home (home) open it at once."
}
_plan_case41() {
  _plan_tunnel >/dev/null; keys dhaka ctg
  printf '%s\n' '[Interface]' 'PrivateKey = SECRET(dhaka)' 'ListenPort = 51820' '[Peer]' 'PublicKey = PUBLIC(ctg)' 'Endpoint = 192.0.2.10:51820' 'AllowedIPs = 10.9.0.2/32, 10.47.1.0/24' >/tmp/dhaka.conf
  printf '%s\n' '[Interface]' 'PrivateKey = SECRET(ctg)' 'ListenPort = 51820' '[Peer]' 'PublicKey = PUBLIC(dhaka)' 'Endpoint = 203.0.113.10:51820' 'AllowedIPs = 10.9.0.1/32, 10.47.0.0/24' >/tmp/ctg.conf
  tunnel ctg 10.9.0.2/24 /tmp/ctg.conf; keys dhaka; tunnel dhaka 10.9.0.1/24 /tmp/dhaka.conf
  echo "Case 41. The router in Dhaka was set up again after a broken disk. Since then Karim (karim) does not reach the orders (10.47.0.10:8080). Both routers have internet."
}
_plan_case42() {
  _plan_badges >/dev/null; badge mitu office -1; badge bhola kitchen
  cat >/tmp/staff.conf <<'CONF'
pid /run/nginx/front.pid;
events {}
http {
  map $ssl_client_s_dn $team { default nobody; ~O=office office; ~O=kitchen kitchen; }
  server {
    listen 443 ssl;
    ssl_certificate /etc/certs/site.crt; ssl_certificate_key /etc/certs/site.key;
    ssl_client_certificate /etc/certs/staff.crt; ssl_verify_client on;
    root /srv/staff; default_type text/plain;
    location = /salaries { if ($team != office) { return 403; } }
  }
}
CONF
  front /tmp/staff.conf
  echo "Case 42. Since this morning Mitu (badge mitu) opens no staff page, from the counter or from home. Bhola (badge bhola) sees the orders. Nobody changed anything."
}

# Broken things for the review of Part 8
_plan_case43() {
  _plan_docker >/dev/null
  ip -n server link add reports0 type bridge; ip -n server addr add 172.19.0.1/16 dev reports0; ip -n server link set reports0 up
  box server reports0 report 172.19.0.2/16
  echo "Case 43. A new container (report, 172.19.0.2) was put on the server, in a network of its own. It gets nothing from the internet (198.51.100.80). The old ones, site and db, do."
}
_plan_case44() {
  _plan_racks >/dev/null
  ip -n s1 link add vx42 type vxlan id 42 dstport 4789 local 10.0.1.11 remote 10.0.2.12 dev eth0; ip -n s2 link add vx42 type vxlan id 42 dstport 4789 local 10.0.2.12 remote 10.0.1.11 dev eth0
  local n; for n in s1 s2; do ip -n $n link set vx42 master br0 up; done; for n in site db; do ip -n $n link set eth0 mtu 1450; done
  on core nft -f - <<'NFT'
table ip rules {
  chain between {
    type filter hook forward priority filter; policy drop;
    ct state established,related accept
    ip protocol icmp accept
    tcp dport { 22, 443 } accept
    counter comment "everything else"
  }
}
NFT
  (on s2 nc -lk 22 >/dev/null 2>&1 &); sleep 0.3
  echo "Case 44. The router between the racks (core) got a strict list last night. The servers s1 and s2 reach each other (ping, ssh). The containers site (172.20.0.11) and db (172.20.0.12) do not."
}
_plan_case45() {
  _plan_cluster >/dev/null
  on n1 nft -f - <<'NFT'
table ip netpolicy {
  chain client_out {
    type filter hook forward priority filter; policy accept;
    iifname "client" ct state established,related accept
    iifname "client" ip daddr { 10.244.1.11, 10.244.2.12, 10.244.2.13 } tcp dport 8080 counter accept
    iifname "client" counter drop
  }
}
NFT
  echo "Case 45. The pod client got a policy: it may only talk to the shop. Since then it does not open http://shop any more. The three shop pods are ready."
}
_plan_case46() {
  _plan_cloud >/dev/null
  cloudroute private 0.0.0.0/0 nat; cloudroute reports 10.20.0.0/16 peer; cloudroute private 10.30.0.0/16 peer; cloudroute private 10.30.1.0/24 nat
  echo "Case 46. The machine reports (10.30.1.10) must read the orders of db (10.20.2.60:5432). The bridge between the two VPCs is active, and both sides have written their road. Still nothing."
}
_plan_case47() {
  _plan_friday >/dev/null
  on isp tc qdisc change dev dc root netem delay 10ms rate 10mbit limit 200
  on router tc qdisc replace dev wan root handle 1: htb default 30
  on router tc class add dev wan parent 1: classid 1:1 htb rate 9500kbps 2>/dev/null
  on router tc class add dev wan parent 1:1 classid 1:20 htb rate 3000kbps ceil 9500kbps prio 1 2>/dev/null
  on router tc class add dev wan parent 1:1 classid 1:30 htb rate 6500kbps ceil 9500kbps prio 2 2>/dev/null
  local c; for c in 20 30; do on router tc qdisc add dev wan parent 1:$c fq_codel; done
  on router nft -f - <<'NFT'
table ip sorting {
  chain p {
    type filter hook postrouting priority mangle; policy accept;
    oifname "wan" ip saddr 192.168.1.10 meta priority set 1:20 counter comment "money"
  }
}
NFT
  echo "Case 47. The shop's line carries 10 Mbps. Rafi gave the card machine a class of its own on the router. When the guests come (crowded 25), paying (pay) is as slow as before."
}
_plan_case48() {
  _plan_shop >/dev/null
  cat >/tmp/shield.c <<'CODE'
#include <linux/bpf.h>
#include <linux/if_ether.h>
#include <linux/ip.h>
#include <bpf/bpf_helpers.h>
#include <bpf/bpf_endian.h>
struct { __uint(type, BPF_MAP_TYPE_HASH); __uint(max_entries, 1024); __type(key, __u32); __type(value, __u64); } banned SEC(".maps");
SEC("xdp")
int shield(struct xdp_md *ctx)
{
    void *data = (void *)(long)ctx->data, *end = (void *)(long)ctx->data_end;
    struct ethhdr *eth = data;
    struct iphdr *ip = data + sizeof(*eth);
    if ((void *)(ip + 1) > end || eth->h_proto != bpf_htons(ETH_P_IP)) return XDP_PASS;
    __u32 from = ip->saddr;
    __u64 *count = bpf_map_lookup_elem(&banned, &from);
    if (!count) return XDP_PASS;
    __sync_fetch_and_add(count, 1);
    return XDP_DROP;
}
char LICENSE[] SEC("license") = "GPL";
CODE
  compile /tmp/shield.c; attach router wan /tmp/shield.o
  bpftool map update name banned key 192 0 2 200 value 0 0 0 0 0 0 0 0; bpftool map update name banned key 198 51 100 80 value 0 0 0 0 0 0 0 0
  echo "Case 48. Our own website (198.51.100.80) opens for nobody in the shop. The name server beside it (198.51.100.53) answers. The company says: the answers of the website do reach your router."
}

# Broken nights in the company, for the last review.
_plan_case49() {
  _plan_company >/dev/null; on upper bridge vlan del dev ground vid 30; ip -n guest addr flush dev eth0; dhcp guest >/dev/null
  echo "Case 49. Upstairs was cleaned up last night. This morning the phones of the customers join the Wi-Fi and get an address, and nothing opens. The manager, on the same floor, works as always."
}
_plan_case50() {
  _plan_company >/dev/null; ip -n dns addr del 198.51.100.53/24 dev eth0; ip -n dns addr add 198.51.100.54/24 dev eth0; ip -n dns route add default via 198.51.100.1
  echo "Case 50. Since ten o'clock 'the internet is down' for everybody. The database by its name (db.rina.internal) opens. The provider says: nothing is wrong, and we wrote to you last month."
}
_plan_case51() {
  _plan_company >/dev/null; ip -n counter route replace default via 10.47.1.3; falls r2
  echo "Case 51. The second router (r2) went out for repair at noon. It was not even in charge. Since then the counter has no internet and no database. The manager, in the same room, has both."
}
_plan_case52() {
  _plan_company >/dev/null
  on ctg nft 'table ip gate { chain in { type filter hook input priority 0; iifname "big" udp dport 51820 ip saddr != 203.0.113.10 drop; }; }'
  falls r1; waitchief r2; sleep 2
  echo "Case 52. r1 lost its power, and r2 took over as in every drill. Dhaka works. Karim in Chattogram sees no orders. The tunnel script is on both routers, and the keys are right."
}
_plan_case53() {
  _plan_company >/dev/null
  on isp1 nft 'table ip quiet { chain f { type filter hook forward priority 0; ip protocol icmp drop; }; }'; waitchief r2
  echo "Case 53. Since this morning the whole company runs on the second, slow line. The first provider has measured his line three times: 50 Mbps, no fault. r1 is healthy, all lights are on."
}
_plan_case54() {
  _plan_company >/dev/null; ip -n attic link set eth0 down; ip -n attic addr flush dev eth0; ip -n attic link set eth0 address 02:00:00:00:02:77; ip -n attic link set eth0 up; dhcp attic >/dev/null
  echo "Case 54. The recorder in the attic was replaced by the same model. It has an address and it records. From the office, http://attic.rina.internal:8080/ does not open any more."
}

# lab mystery: one of the first 48 cases, and nobody says which. (MYSTERY=14 lab mystery takes that one.) answer: the solution's place
_plan_mystery() {
  local n=${MYSTERY:-$((RANDOM % 48 + 1))}; "_plan_case$n" >/tmp/mystery; sed -E 's/^Case [0-9]+\. //' /tmp/mystery; echo "$n $SECONDS" >/run/mystery
}
answer() { local n t; read -r n t </run/mystery; echo "It was case $n, in the review of Part $(((n - 1) / 6 + 1)). You had it for $(((SECONDS - t) / 60)) minutes."; }

# lab <plan>: throw the old network away and build a new one. "lab off" only throws away.
lab() {
  _off
  [ "$1" = off ] && return
  if ! declare -F "_plan_$1" >/dev/null; then
    echo "plans: $(declare -F | sed -n 's/.*_plan_//p' | xargs)"; return 1
  fi
  "_plan_$1"
}
