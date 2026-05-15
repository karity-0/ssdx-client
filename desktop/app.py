from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path


APP_TITLE = "ssdx desktop client"
DEFAULT_WS_URL = "ws://localhost:8000/ws"


def app_dir() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def resource_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(sys._MEIPASS)  # type: ignore[attr-defined]
    return Path(__file__).resolve().parents[1]


def load_config() -> dict:
    config_path = app_dir() / "config.json"
    if not config_path.exists():
        return {}

    try:
        return json.loads(config_path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"config.json 형식이 올바르지 않습니다: {exc}") from exc


def resolve_ws_url() -> str:
    env_url = os.getenv("SSDX_WS_URL")
    if env_url:
        return env_url

    config = load_config()
    return str(config.get("ws_url") or DEFAULT_WS_URL)


def load_client_html(ws_url: str) -> str:
    root = resource_root()
    html_path = root / "index.html"
    css_path = root / "styles.css"
    js_path = root / "app.js"

    for path in (html_path, css_path, js_path):
        if not path.exists():
            raise FileNotFoundError(f"클라이언트 리소스를 찾을 수 없습니다: {path}")

    html = html_path.read_text(encoding="utf-8")
    css = css_path.read_text(encoding="utf-8")
    js = js_path.read_text(encoding="utf-8")

    replacement = f"const WS_URL = {json.dumps(ws_url, ensure_ascii=False)};"
    js = re.sub(r'const\s+WS_URL\s*=\s*["\'].*?["\'];', replacement, js, count=1)

    html = re.sub(
        r'<link\s+rel=["\']stylesheet["\']\s+href=["\']styles\.css["\']\s*/?>',
        f"<style>\n{css}\n</style>",
        html,
        count=1,
    )
    html = re.sub(
        r'<script\s+src=["\']app\.js["\']\s+defer\s*></script>',
        f"<script>\n{js}\n</script>",
        html,
        count=1,
    )

    return html


def main() -> None:
    import webview

    ws_url = resolve_ws_url()
    html = load_client_html(ws_url)

    window = webview.create_window(
        APP_TITLE,
        html=html,
        width=730,
        height=500,
        min_size=(360, 360),
        resizable=True,
    )
    webview.start(debug=False)


if __name__ == "__main__":
    main()
