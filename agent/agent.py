#!/usr/bin/env python3
"""
RemoteLink Native Agent
=======================
Run this on the VIEWER's machine alongside the browser tab.

It connects to the RemoteLink signaling server via Socket.IO,
joins the same session room, and executes real OS-level mouse
and keyboard actions using pyautogui.

This gives the HOST true control over the viewer's desktop —
clicks, drags, keyboard, scroll — not just a cursor overlay.

Usage:
    pip install python-socketio[client] pyautogui pillow
    python agent.py --server http://localhost:3000 --session <SESSION_ID>

Or with prompts:
    python agent.py
"""

import argparse
import sys
import time
import threading
import logging

logging.basicConfig(level=logging.INFO, format='[Agent] %(message)s')
log = logging.getLogger('remotelink')

# ── Dependency check ─────────────────────────────────────
try:
    import socketio
except ImportError:
    sys.exit("Missing: pip install python-socketio[client]")

try:
    import pyautogui
except ImportError:
    sys.exit("Missing: pip install pyautogui pillow")

import pyautogui
pyautogui.FAILSAFE = True          # move mouse to top-left corner to abort
pyautogui.PAUSE    = 0             # no artificial delay between calls

# ── Screen dimensions ────────────────────────────────────
SW, SH = pyautogui.size()
log.info(f"Screen: {SW}×{SH}")


def frac_to_px(x: float, y: float) -> tuple[int, int]:
    """Convert 0-1 fractions to screen pixel coordinates."""
    return int(x * SW), int(y * SH)


# ── Command dispatcher ───────────────────────────────────
# Commands match the Cmd interface in useWebRTC.ts exactly.

def dispatch(cmd: dict):
    t = cmd.get('type')

    if t == 'move':
        px, py = frac_to_px(cmd['x'], cmd['y'])
        pyautogui.moveTo(px, py, duration=0)

    elif t == 'down':
        px, py = frac_to_px(cmd['x'], cmd['y'])
        btn = {0: 'left', 1: 'middle', 2: 'right'}.get(cmd.get('btn', 0), 'left')
        pyautogui.mouseDown(px, py, button=btn)

    elif t == 'up':
        px, py = frac_to_px(cmd['x'], cmd['y'])
        btn = {0: 'left', 1: 'middle', 2: 'right'}.get(cmd.get('btn', 0), 'left')
        pyautogui.mouseUp(px, py, button=btn)

    elif t == 'wheel':
        dy = cmd.get('dy', 0)
        # pyautogui scroll: positive = up, negative = down
        # browser deltaY: positive = down, so invert
        clicks = int(-dy / 100) or (-1 if dy > 0 else 1)
        pyautogui.scroll(clicks)

    elif t == 'key':
        key    = cmd.get('key', '')
        ctrl   = cmd.get('ctrl', False)
        alt    = cmd.get('alt', False)
        shift  = cmd.get('shift', False)

        # Map browser key names → pyautogui key names
        KEY_MAP = {
            'Enter': 'enter', 'Backspace': 'backspace', 'Delete': 'delete',
            'Tab': 'tab', 'Escape': 'esc', 'ArrowUp': 'up', 'ArrowDown': 'down',
            'ArrowLeft': 'left', 'ArrowRight': 'right', 'Home': 'home',
            'End': 'end', 'PageUp': 'pageup', 'PageDown': 'pagedown',
            'F1':'f1','F2':'f2','F3':'f3','F4':'f4','F5':'f5','F6':'f6',
            'F7':'f7','F8':'f8','F9':'f9','F10':'f10','F11':'f11','F12':'f12',
            'Insert': 'insert', 'CapsLock': 'capslock',
            ' ': 'space',
        }

        pg_key = KEY_MAP.get(key, key.lower() if len(key) == 1 else None)
        if not pg_key:
            return  # unknown key, skip

        hotkeys = []
        if ctrl:  hotkeys.append('ctrl')
        if alt:   hotkeys.append('alt')
        if shift: hotkeys.append('shift')
        hotkeys.append(pg_key)

        if len(hotkeys) > 1:
            pyautogui.hotkey(*hotkeys)
        else:
            pyautogui.press(pg_key)

    elif t == 'ping':
        pass


# ── Socket.IO client ─────────────────────────────────────

def run(server_url: str, session_id: str):
    sio = socketio.Client(logger=False, engineio_logger=False)

    @sio.event
    def connect():
        log.info(f"Connected to {server_url}")
        # Join session as 'agent' role — server relays commands to us
        sio.emit('join-session', {'sessionId': session_id, 'role': 'agent'})
        log.info(f"Joined session {session_id[:8]}… as agent")
        log.info("Ready. Host can now control this machine.")
        log.info("Move mouse to TOP-LEFT CORNER to emergency-stop.")

    @sio.event
    def disconnect():
        log.info("Disconnected from server")

    @sio.on('peer-joined')
    def on_peer_joined(data):
        log.info(f"Peer joined: {data.get('peerRole')}")

    @sio.on('peer-left')
    def on_peer_left(data):
        log.info("Peer left session")

    # The host sends commands via the data channel in the browser.
    # The browser viewer tab also forwards them to the server as
    # 'agent-cmd' events so the agent can execute them natively.
    @sio.on('agent-cmd')
    def on_agent_cmd(data):
        cmd = data.get('cmd', {})
        cw  = data.get('cw', SW)   # capture width used by host
        ch  = data.get('ch', SH)   # capture height used by host

        # Re-scale fractions from capture dims to actual screen
        # (in case agent screen != capture screen resolution)
        if 'x' in cmd and cw:
            cmd['x'] = cmd['x'] * cw / SW
        if 'y' in cmd and ch:
            cmd['y'] = cmd['y'] * ch / SH

        try:
            dispatch(cmd)
        except pyautogui.FailSafeException:
            log.warning("FAILSAFE triggered — mouse moved to corner. Agent stopped.")
            sio.disconnect()
            sys.exit(0)
        except Exception as e:
            log.warning(f"Dispatch error: {e}")

    try:
        sio.connect(server_url, socketio_path='/socket.io', transports=['websocket'])
        sio.wait()
    except KeyboardInterrupt:
        log.info("Stopped by user")
    except Exception as e:
        log.error(f"Connection failed: {e}")
        sys.exit(1)
    finally:
        if sio.connected:
            sio.disconnect()


# ── Entry point ──────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description='RemoteLink Native Agent')
    parser.add_argument('--server',  default='', help='Server URL (e.g. http://localhost:3000)')
    parser.add_argument('--session', default='', help='Session ID from the host')
    args = parser.parse_args()

    server  = args.server  or input("Server URL [http://localhost:3000]: ").strip() or 'http://localhost:3000'
    session = args.session or input("Session ID: ").strip()

    if not session:
        sys.exit("Session ID is required")

    print(f"\n  RemoteLink Native Agent")
    print(f"  Server : {server}")
    print(f"  Session: {session[:8]}…")
    print(f"  Screen : {SW}×{SH}")
    print(f"\n  FAILSAFE: move mouse to TOP-LEFT corner to stop\n")

    run(server, session)


if __name__ == '__main__':
    main()
