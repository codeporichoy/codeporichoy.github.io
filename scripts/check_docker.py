"""Run the bash blocks of a Docker chapter and compare them with the output it prints.

Usage: python3 scripts/check_docker.py docs/docker/containers.md [...]
       python3 scripts/check_docker.py --down      (remove the lab again)

Nothing runs against your own Docker. The script starts a separate Docker
daemon inside a container called "codeporichoy-lab" and runs every command in
there, so your containers, images and volumes are never touched. Set LAB=2 (or
any name) to use a second lab and check chapters side by side.

A chapter runs as one shell session that starts without containers, volumes or
networks. A ```bash block is compared only when the next code block is
```text [আউটপুট]. Blocks marked ```bash [চালাবেন না] are skipped. IDs, sizes,
dates and durations differ on every run, so they are ignored.
"""

import os
import re
import subprocess
import sys
import time

BLOCK = re.compile(r"^```(\S*)[ \t]*(.*?)\n(.*?)^```[ \t]*$", re.M | re.S)
OUTPUT = "[আউটপুট]"
SKIP = "[চালাবেন না]"
MARK = "@@block"
LAB = "codeporichoy-lab" + os.environ.get("LAB", "")
IMAGE = "codeporichoy-lab"

DOCKERFILE = """
FROM docker:29-dind
RUN apk add --no-cache bash coreutils curl findutils git grep jq openssh-client python3 sed
"""

# Images that chapters build have other names and are removed after each run.
PULLED = (
    "alpine busybox caddy curlimages/curl adminer docker eclipse-temurin gcr.io/distroless/python3-debian13 "
    "gcr.io/distroless/static-debian13 golang hello-world mongo mysql nginx node postgres "
    "prom/prometheus python redis registry traefik wordpress aquasec/trivy ghcr.io/google/cadvisor "
    "hadolint/hadolint nginxinc/nginx-unprivileged"
).split()

RESET = f"""
pkill -x bash
docker swarm leave --force
docker ps -aq | xargs -r docker rm -fv
docker volume prune -af
docker network prune -f
docker buildx prune -af
docker images --format '{{{{.Repository}}}} {{{{.ID}}}}' | while read -r name id; do
  case " {' '.join(PULLED)} " in *" $name "*) ;; *) docker rmi -f "$id" ;; esac
done
docker context ls -q | grep -v '^default$' | xargs -r docker context rm -f
rm -rf /home/rina && mkdir -p /home/rina
"""

# From a file, because commands such as "docker compose exec" read standard input.
RUN = "cat > /tmp/chapter.sh && exec bash /tmp/chapter.sh < /dev/null"

SAME = [
    (r"sha256:[0-9a-f]{7,}|\b[0-9a-f]{64}\b|\b[0-9a-f]{12}\b", "ID"),
    (r"(?:About |Less than )?(?:an?|\d+) (?:second|minute|hour|day|week|month|year)s?", "TIME"),
    (r"\d{4}-\d\d-\d\d[T ][\d:.]+Z?(?: [+-]\d{4}(?: \w+)?)?|\d\d/\w{3}/\d{4}:[\d:]+", "DATE"),
    (r"\b\d+(?:\.\d+)?(?:e[+-]\d+)? ?[kKMGT]?i?B\b", "SIZE"),
    (r"\b\d+(?:\.\d+)?%", "PERCENT"),
    (r"\b\d+(?:\.\d+)?m?s\b", "SPAN"),
    (r"\b172\.\d+\.", "172.x."),
    (r"\b\d+\.\d+\.\d+\b", "VERSION"),
    (r"[ \t]+", " "),
]


def quiet(*command, **options):
    return subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, **options)


def start_lab():
    if quiet("docker", "exec", LAB, "docker", "info").returncode == 0:
        return
    print(f"starting {LAB} ...", file=sys.stderr)
    built = quiet("docker", "build", "-q", "-t", IMAGE, "-", input=DOCKERFILE)
    if built.returncode:
        sys.exit(built.stdout)
    quiet("docker", "rm", "-f", LAB)
    made = quiet(
        "docker", "run", "-d", "--privileged", "--name", LAB, "--hostname", "lab", "--memory", "3g",
        "-v", f"{LAB}:/var/lib/docker", IMAGE, "dockerd", "--host=unix:///var/run/docker.sock",
    )
    if made.returncode:
        sys.exit(made.stdout)
    for _ in range(60):
        if quiet("docker", "exec", LAB, "docker", "info").returncode == 0:
            return
        time.sleep(1)
    sys.exit(f"{LAB} did not start:\n" + quiet("docker", "logs", "--tail", "20", LAB).stdout)


def stop_lab():
    print(quiet("docker", "rm", "-f", LAB).stdout, quiet("docker", "volume", "rm", LAB).stdout, end="")
    quiet("docker", "rmi", IMAGE)


def run(codes, timeout=600):
    """Return what each block prints, stdout and stderr together."""
    start_lab()
    names = "|".join(re.escape(name) for name in PULLED)
    wanted = sorted(set(re.findall(rf"(?<![\w./-])(?:{names}):[\w][\w.-]*", "\n".join(codes))) | {"hello-world"})
    pull = "\n".join(f"docker image inspect {i} >/dev/null 2>&1 || docker pull -q {i}" for i in wanted)
    quiet("docker", "exec", "-i", LAB, "sh", "-s", input=RESET + pull)
    script = "\n".join(f"printf '\\n{MARK} {n}\\n'\n{code}" for n, code in enumerate(codes))
    # Progress bars are left out, as they are in the book.
    settings = {
        "HOME": "/home/rina", "TZ": "Asia/Dhaka", "LC_ALL": "C.UTF-8", "TERM": "dumb",
        "BUILDKIT_PROGRESS": "quiet", "COMPOSE_PROGRESS": "quiet", "COMPOSE_MENU": "0",
        "BUILDX_GIT_INFO": "false",
    }
    env = [part for item in settings.items() for part in ("-e", "=".join(item))]
    done = quiet("docker", "exec", "-i", "-w", "/home/rina", *env, LAB, "sh", "-c", RUN, input=script, timeout=timeout)
    found = re.split(rf"\n{MARK} \d+\n", done.stdout)[1:]
    if len(found) != len(codes):
        sys.exit(f"the shell stopped after block {len(found)} of {len(codes)}\n{done.stdout[-800:]}")
    return ["\n".join(line.rstrip() for line in out.strip("\n").split("\n")) for out in found]


def plain(text):
    for pattern, word in SAME:
        text = re.sub(pattern, word, text)
    return text.strip()


def check(path):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    blocks = list(BLOCK.finditer(text))
    live = [i for i, b in enumerate(blocks) if b[1] == "bash" and SKIP not in b[2]]
    printed = dict(zip(live, run([blocks[i][3] for i in live]))) if live else {}
    compared = failed = 0
    for i, actual in printed.items():
        following = blocks[i + 1] if i + 1 < len(blocks) else None
        if not (following and following[1] == "text" and OUTPUT in following[2]):
            continue
        compared += 1
        if plain(actual) != plain(following[3]):
            failed += 1
            line = text.count("\n", 0, blocks[i].start()) + 1
            print(f"{path}:{line}: output differs\n--- actual\n{actual}\n--- in chapter\n{following[3]}")
    print(f"{path}: {len(live)} blocks ran, {compared} outputs compared, {failed} failed")
    return failed


if __name__ == "__main__":
    if sys.argv[1:] == ["--down"]:
        stop_lab()
    elif len(sys.argv) > 1:
        sys.exit(1 if sum(map(check, sys.argv[1:])) else 0)
    else:
        sys.exit(__doc__)
