"""Local recreation of the Whiskers Studios (DoomsDay CTF) live web challenge.

Serves a snapshot of all public pages plus the discovered hidden routes and
re-implements the studio-cipher / proof-of-work gate from chall_secrets.py.

Run:  python3 server.py        # listens on 0.0.0.0:8000 (same as the original container)
"""
import os
import re
import secrets
from flask import Flask, Response, request, redirect

import chall_secrets as S

BASE = os.path.dirname(os.path.abspath(__file__))
PAGES = os.path.join(BASE, "pages")
STATIC = os.path.join(BASE, "static")

app = Flask(__name__)
app.secret_key = "whiskers-local-recreation"


def djb2(text: str) -> int:
    h = 5381
    for ch in text:
        h = ((h << 5) + h + ord(ch)) & 0xFFFFFFFF
    return h


@app.after_request
def studio_headers(resp):
    resp.headers["X-Whiskers-Studio"] = S.STUDIO_KEY.decode()
    resp.headers["X-Whiskers-Vault"] = S.VAULT_HEADER_HINT
    return resp


def serve_snapshot(path: str):
    rel = path.strip("/")
    fp = os.path.join(PAGES, rel, "index.html") if rel else os.path.join(PAGES, "index.html")
    if os.path.isfile(fp):
        return Response(open(fp, "rb").read(), mimetype="text/html; charset=utf-8")
    return Response("<!doctype html><title>Not Found</title><h1>404 Not Found</h1>", status=404, mimetype="text/html")


@app.route("/static/<path:filename>")
def static_files(filename):
    fp = os.path.join(STATIC, filename)
    if os.path.isfile(fp):
        return Response(open(fp, "rb").read())
    return Response("Not Found", status=404)


@app.route("/")
def home():
    return serve_snapshot("")


@app.route("/employee-2e77eca9", methods=["GET", "POST"])
def employee_portal():
    if request.method == "GET":
        html = serve_snapshot(S.STAFF_PORTAL_ROUTE).get_data(as_text=True)
        html = re.sub(r'name="cid" value="[^"]*"', 'name="cid" value="%s"' % secrets.token_hex(8), html)
        html = re.sub(r'name="pow_nonce" value="[^"]*"', 'name="pow_nonce" value="%s"' % secrets.token_hex(6), html)
        return Response(html, mimetype="text/html; charset=utf-8")

    form = request.form
    nonce = form.get("pow_nonce", "")
    if form.get("pow_answer") != str(djb2(nonce)):
        return Response("Access denied: proof-of-work failed.", status=403, mimetype="text/html")
    if form.get("company"):
        return Response("Access denied: bot trap triggered.", status=403, mimetype="text/html")
    if form.get("token") != S.EMP_ACCESS_TOKEN or form.get("lore") != S.LORE_INKY_DEBUT:
        html = serve_snapshot(S.STAFF_PORTAL_ROUTE).get_data(as_text=True)
        html = html.replace(
            "<p class=\"muted\">Staff access only.",
            "<div class=\"note\">Access denied: invalid token or lore answer.</div>\n  <p class=\"muted\">Staff access only.",
        )
        return Response(html, mimetype="text/html; charset=utf-8")
    resp = redirect("/archive")
    resp.set_cookie("whiskers_staff", "1")
    return resp


@app.route("/archive")
@app.route("/vault")
def protected():
    if request.cookies.get("whiskers_staff") != "1" and request.headers.get("X-Whiskers-Studio") != S.STUDIO_KEY.decode():
        resp = serve_snapshot("403-denied")
        resp.status_code = 403
        return resp
    return Response(
        "<!doctype html><title>Archive Manager</title><h1>Archive Manager</h1>"
        "<p>Authenticated staff session. The production vault key is transmitted as a request header.</p>"
        "<p>Recreated from the live instance snapshot; see README.md for the remaining stages.</p>",
        mimetype="text/html; charset=utf-8",
    )


@app.route("/<path:path>")
def catch_all(path):
    return serve_snapshot("/" + path)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=8000)
