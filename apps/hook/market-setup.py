#!/usr/bin/env python3
"""Le Souk-Mercatino de Weihnachten: joins your Claude Code sessions and your commits to the market.

One file, only the Python standard library (3.14 or newer). The market page hands it to you with the
market's address, the team token and your GitHub login already filled in, so there is nothing to type:

    python3 souk-setup.py            set everything up (run it inside a repository you commit in)
    python3 souk-setup.py setup /path/to/repo      the same, for a repository elsewhere
    python3 ~/.config/souk/souk-hook.py add-repo   later: count the commits of one more repository
    python3 souk-setup.py check      send one test event
    python3 souk-setup.py leave      remove what the setup added

Only three things ever leave your machine: the event name, your player name and a hash of the session
id. Prompts, tool names, file paths and the transcript are never read. Setup writes only here:
~/.config/souk/ (a copy of this file, because it holds the token), ~/.claude/settings.json (our hook
entries are added, yours are kept, and a backup is made first) and .git/hooks/post-commit of the
repository you run it in (never over a hook that is already there). Please delete the downloaded file
once it has run: it holds the team token.
"""

import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

# filled in by the market when you download this file
URL = "@@MARKET_URL@@"
TOKEN = "@@MARKET_TOKEN@@"
PLAYER = "@@MARKET_PLAYER@@"

# the events of Claude Code the market accepts, and `Commit`, which only the git hook sends
HOOK_EVENTS = [
    "SessionStart",
    "UserPromptSubmit",
    "PostToolUse",
    "Notification",
    "Stop",
    "StopFailure",
    "SubagentStart",
    "SubagentStop",
    "SessionEnd",
]
RETRIED_EVENTS = ["SessionStart", "SessionEnd"]
TIMEOUT_SECONDS = 1.5
MAX_RETRIES = 2
MAX_WAIT_SECONDS = 2.0

MARKER = "souk-market-hook"  # in the git hook we write, so we only ever touch our own
SCRIPT_NAME = "souk-hook.py"  # our copy in ~/.config/souk/, the name our Claude Code hook entries carry


def config_dir():
    return Path.home() / ".config" / "souk"


def session_hash(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:32]


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """The token must never follow a redirect to somewhere else."""

    def redirect_request(self, *args, **kwargs):
        return None


def send(event, session):
    """Posts one event. Never raises. Returns accepted, refused, limited or unreachable."""
    body = json.dumps({"event": event, "player": PLAYER, "session": session}).encode("utf-8")
    opener = urllib.request.build_opener(_NoRedirect)
    retries = MAX_RETRIES if event in RETRIED_EVENTS else 0
    attempt = 0
    while True:
        request = urllib.request.Request(
            URL.rstrip("/") + "/api/event",
            data=body,
            method="POST",
            headers={"content-type": "application/json", "authorization": "Bearer " + TOKEN},
        )
        try:
            with opener.open(request, timeout=TIMEOUT_SECONDS) as response:
                return "accepted" if 200 <= response.status < 300 else "refused"
        except urllib.error.HTTPError as error:
            if error.code != 429:
                return "refused"
            if attempt >= retries:
                return "limited"
            try:
                wait = min(float(error.headers.get("retry-after", "")), MAX_WAIT_SECONDS)
            except ValueError:
                wait = 1.0
            attempt += 1
            time.sleep(max(wait, 0.0) or 1.0)
        except Exception:
            return "unreachable"


def run_hook():
    """Hook mode, run by Claude Code: the event arrives on standard input. Says nothing, never fails."""
    try:
        data = json.loads(sys.stdin.read())
        event = data.get("hook_event_name")
        session = data.get("session_id")
        if event in HOOK_EVENTS and isinstance(session, str) and session:
            send(event, session_hash(session))
    except Exception:
        pass


def run_commit():
    """Commit mode, run by the git post-commit hook. Says nothing, never fails."""
    try:
        send("Commit", session_hash("git-commit:" + PLAYER))
    except Exception:
        pass


def _command(mode):
    return '"%s" "%s" %s' % (Path(sys.executable).as_posix(), (config_dir() / SCRIPT_NAME).as_posix(), mode)


def _git(*args, cwd):
    try:
        out = subprocess.run(["git", *args], cwd=str(cwd), capture_output=True, text=True, timeout=10)
    except Exception:
        return None
    return out.stdout.strip() if out.returncode == 0 else None


def _write_private(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    try:
        path.chmod(0o600)
    except OSError:
        pass


def _hook_file(cwd):
    """Where this repository's post-commit hook lives, or a reason it cannot be used."""
    top = _git("rev-parse", "--show-toplevel", cwd=cwd)
    if top is None:
        return None, "%s is not a git repository, so no commit hook was added there. Commits only count once a repository has the hook: go into your repository and run\n  python3 %s add-repo\nor give its folder: python3 %s add-repo /path/to/your/repository" % (cwd, (config_dir() / SCRIPT_NAME).as_posix(), (config_dir() / SCRIPT_NAME).as_posix())
    own = _git("config", "core.hooksPath", cwd=cwd)
    if own:
        return None, "%s keeps its hooks in a folder of its own (%s), so nothing was changed. Add this line to its post-commit hook:\n  %s" % (top, own, _command("commit") + " >/dev/null 2>&1 || true")
    path = _git("rev-parse", "--git-path", "hooks/post-commit", cwd=cwd)
    if path is None:
        return None, "Could not find the hooks folder of %s." % top
    file = Path(path)
    return (file if file.is_absolute() else Path(cwd) / file), top


def _hook_text():
    return "#!/bin/sh\n# %s: counts this commit on the market's tree. Remove it with: python3 %s leave\n%s >/dev/null 2>&1 || true\n" % (
        MARKER,
        (config_dir() / SCRIPT_NAME).as_posix(),
        _command("commit"),
    )


def install_git_hook(cwd):
    file, info = _hook_file(cwd)
    if file is None:
        return [info]
    if file.exists() and MARKER not in file.read_text(encoding="utf-8", errors="replace"):
        return ["%s already has a post-commit hook, so it was not changed. Add this line to it:\n  %s" % (info, _command("commit") + " >/dev/null 2>&1 || true")]
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(_hook_text(), encoding="utf-8")
    file.chmod(0o755)
    return ["Commits in %s now count on the tree." % info]


def _ours(hook):
    return isinstance(hook, dict) and SCRIPT_NAME in str(hook.get("command", ""))


def merge_claude_settings(path):
    """Adds our hook entry for every event; entries of yours stay. A file that cannot be read is left alone."""
    try:
        text = path.read_text(encoding="utf-8") if path.exists() else "{}"
        data = json.loads(text) if text.strip() else {}
        if not isinstance(data, dict) or not isinstance(data.get("hooks", {}), dict):
            raise ValueError("unexpected shape")
        hooks = data.setdefault("hooks", {})
        for event in HOOK_EVENTS:
            if not isinstance(hooks.get(event, []), list):
                raise ValueError("unexpected shape")
    except (ValueError, OSError):
        return ["%s could not be read as settings, so it was not changed. Claude Code sessions will not show up in the market until its \"hooks\" hold an entry for each of the events, each running:\n  %s" % (path, _command("hook"))]
    command = _command("hook")
    for event in HOOK_EVENTS:
        groups = hooks.setdefault(event, [])
        found = False
        for group in groups:
            for hook in (group.get("hooks", []) if isinstance(group, dict) else []):
                if _ours(hook):
                    hook["command"] = command
                    found = True
        if not found:
            groups.append({"hooks": [{"type": "command", "command": command}]})
    if path.exists():
        backup = path.with_name(path.name + ".souk-backup")
        if not backup.exists():
            backup.write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".souk-tmp")
    temp.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    os.replace(str(temp), str(path))
    return ["Claude Code sessions are hooked (%s). Restart Claude Code if it is running." % path]


def remove_claude_settings(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        hooks = data["hooks"]
    except Exception:
        return
    for event in list(hooks):
        groups = hooks[event]
        if not isinstance(groups, list):
            continue
        for group in groups:
            if isinstance(group, dict) and isinstance(group.get("hooks"), list):
                group["hooks"] = [h for h in group["hooks"] if not _ours(h)]
        hooks[event] = [g for g in groups if not (isinstance(g, dict) and g.get("hooks") == [] and len(g) == 1)]
        if not hooks[event]:
            del hooks[event]
    if not hooks:
        del data["hooks"]
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")


def report(outcome):
    return {
        "accepted": "The market received a test event: you are connected.",
        "refused": "The market refused the test event. The token is probably wrong: download the setup again from the market page.",
        "limited": "The market is rate limiting you right now. Wait a few seconds and run it again.",
        "unreachable": "The market did not answer. Check the address, your network and that the server is running.",
    }[outcome]


def add_repos(paths):
    """Install the commit hook in each given folder (the current one when none is given)."""
    lines = []
    for path in paths or [str(Path.cwd())]:
        lines += install_git_hook(Path(path).expanduser().resolve())
    return lines


def install(repos=()):
    me = Path(__file__).resolve()
    # the hooks run our copy, so deleting the downloaded file is fine
    _write_private(config_dir() / SCRIPT_NAME, me.read_text(encoding="utf-8"))
    lines = ["Joined as %s. Our copy of this script is in %s (it holds the token: do not share it)." % (PLAYER, config_dir())]
    if URL.startswith("http://") and not any(h in URL for h in ("//localhost", "//127.0.0.1", "//[::1]")):
        lines.append("Warning: this address is plain http, so the token travels unencrypted.")
    lines += add_repos(repos)
    lines += merge_claude_settings(Path.home() / ".claude" / "settings.json")
    outcome = send("Notification", session_hash("setup"))
    lines.append(report(outcome))
    lines.append("You can delete the file you downloaded now. To undo all of this: python3 %s leave" % (config_dir() / SCRIPT_NAME).as_posix())
    print("\n".join(lines))
    return 0 if outcome == "accepted" else 1


def leave():
    lines = []
    file, _ = _hook_file(Path.cwd())
    if file is not None and file.exists() and MARKER in file.read_text(encoding="utf-8", errors="replace"):
        file.unlink()
        lines.append("Removed the commit hook of this repository (run this in each repository you hooked).")
    remove_claude_settings(Path.home() / ".claude" / "settings.json")
    lines.append("Removed our entries from ~/.claude/settings.json (yours were kept).")
    copy = config_dir() / SCRIPT_NAME
    if copy.exists():
        copy.unlink()
    try:
        config_dir().rmdir()
    except OSError:
        pass
    lines.append("Removed %s, with the token in it." % copy)
    print("\n".join(lines))
    return 0


def main(argv):
    mode = argv[1] if len(argv) > 1 else "setup"
    if mode == "hook":
        run_hook()
        return 0
    if mode == "commit":
        run_commit()
        return 0
    if mode == "check":
        outcome = send("Notification", session_hash("check"))
        print(report(outcome))
        return 0 if outcome == "accepted" else 1
    if mode == "leave":
        return leave()
    if mode == "add-repo":
        print("\n".join(add_repos(argv[2:])))
        return 0
    if mode == "setup":
        return install(argv[2:])
    print("Usage: python3 %s [setup [repository folder...] | add-repo [repository folder...] | check | leave]" % Path(argv[0]).name)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
