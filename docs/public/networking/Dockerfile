# The practice lab of the Networking book: https://codeporichoy.github.io/networking/
FROM debian:13-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    iproute2 iputils-ping iputils-arping traceroute mtr-tiny tcpdump \
    dnsutils curl ca-certificates openssl netcat-openbsd nmap iperf3 ethtool \
    nftables conntrack dnsmasq udhcpc python3 procps less nginx-light frr wireguard-tools \
    unbound nsd keepalived \
    gcc-bpf libbpf-dev bpftool \
 && rm -rf /var/lib/apt/lists/*

# Newer Ubuntu hosts forbid a program called /usr/bin/wg to read our files, even in here. A copy elsewhere may.
RUN cp /usr/bin/wg /usr/local/bin/wg

# The certificate of our practice shop, signed by a practice authority that only this lab trusts.
RUN mkdir -p /etc/lab && cd /etc/lab \
 && openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -subj "/CN=Practice Lab CA" -addext "keyUsage=critical,keyCertSign,cRLSign" -keyout ca.key -out ca.crt \
 && openssl req -newkey rsa:2048 -nodes -subj "/CN=rinacafe.example" -keyout web.key -out web.csr \
 && printf "subjectAltName=DNS:rinacafe.example,DNS:www.rinacafe.example" > san \
 && openssl x509 -req -in web.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 3650 -extfile san -out web.crt \
 && cp ca.crt /usr/local/share/ca-certificates/practice-lab.crt && update-ca-certificates

COPY lab.sh /etc/lab/lab.sh
RUN echo '. /etc/lab/lab.sh; PS1="lab# "' >> /root/.bashrc
WORKDIR /root
CMD ["bash"]
