#!/usr/bin/python3
"""Open a Slack https link straight in the Slack app, skipping the browser redirect tab.

  slack-open https://davismechatronics.slack.com/archives/C0C0881MJ13/p1796242480139129

Builds the slack:// deep link that Slack's own redirect page hands the app
(slack://channel?team=...&id=...&message=...&host=slack.com) and opens that.
Anything it can't convert (another workspace, a file or huddle link) opens in
the browser as before. Used by kitty's open-actions.conf and pin.open_target.
"""
import re
import subprocess
import sys
from urllib.parse import parse_qs, urlencode, urlparse

# Workspace subdomain -> team id. Add a workspace here to deep-link it too.
TEAMS = {"davismechatronics": "T08QTV0D20H"}

ARCHIVES = re.compile(r"^/archives/([A-Z0-9]+)(?:/p(\d{10})(\d{6}))?/?$")


def deep_link(url):
    """The slack:// equivalent of an https Slack link, or None."""
    u = urlparse(url)
    host = u.hostname or ""
    if u.scheme != "https" or not host.endswith(".slack.com"):
        return None
    team = TEAMS.get(host.removesuffix(".slack.com"))
    m = ARCHIVES.match(u.path)
    if not team or not m:
        return None
    channel, secs, micros = m.groups()
    params = {"team": team, "id": channel}
    if secs:
        params["message"] = f"{secs}.{micros}"
    thread = parse_qs(u.query).get("thread_ts")
    if thread:
        params["thread_ts"] = thread[0]
    params["host"] = "slack.com"
    return "slack://channel?" + urlencode(params)


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    url = sys.argv[1]
    subprocess.Popen(["xdg-open", deep_link(url) or url], stdin=subprocess.DEVNULL,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)


if __name__ == "__main__":
    main()
