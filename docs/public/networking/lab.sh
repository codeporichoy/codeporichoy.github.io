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
  rm -rf /etc/netns /run/dhcp.pid; _port=0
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
# "router" must exist already. Its outside card is "wan".
_internet() {
  _new isp web dns
  _wire router wan 02:00:00:00:02:10 isp shop 02:00:00:00:02:01
  _switch dc
  _plug dc isp dc 02:00:00:00:03:01 198.51.100.1/24
  _plug dc web eth0 02:00:00:00:03:80 198.51.100.80/24
  _plug dc dns eth0 02:00:00:00:03:53 198.51.100.53/24
  ip -n router addr add 203.0.113.10/24 dev wan
  ip -n isp addr add 203.0.113.1/24 dev shop
  local name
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
  _dns router web isp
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

# lab <plan>: throw the old network away and build a new one. "lab off" only throws away.
lab() {
  _off
  [ "$1" = off ] && return
  if ! declare -F "_plan_$1" >/dev/null; then
    echo "plans: $(declare -F | sed -n 's/.*_plan_//p' | xargs)"; return 1
  fi
  "_plan_$1"
}
