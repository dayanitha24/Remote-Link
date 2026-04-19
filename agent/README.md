# RemoteLink Native Agent

The native agent runs on the **viewer's machine** and gives the host
**real OS-level mouse and keyboard control** — actual clicks, drags,
typing, scroll — not just a cursor overlay.

## How it works

```
Host browser  →  data channel  →  Viewer browser  →  Socket.IO  →  Agent (Python)
                                        ↕                               ↕
                                  cursor overlay               pyautogui (real OS input)
```

The viewer's browser tab already shows a cursor overlay.
With the agent running, every host command also goes through the
signaling server to the Python agent, which executes it natively.

## Setup (viewer's machine only)

```bash
# 1. Install dependencies
pip install python-socketio[client] pyautogui pillow

# 2. Run (it will prompt you for server URL and session ID)
python agent.py

# Or pass arguments directly:
python agent.py --server http://localhost:3000 --session YOUR_SESSION_ID
```

## Windows note

On Windows, pyautogui may need:
```
pip install pygetwindow
```

On some systems you may also need:
```
pip install pymsgbox pyperclip pyscreeze
```

## Linux note

On Linux with Wayland, pyautogui may not work. Use X11 session instead,
or use `xdotool` as an alternative backend.

## Safety

- Move mouse to the **top-left corner** of the screen to trigger the
  failsafe and immediately stop the agent.
- The agent only accepts commands from the same session room — it does
  not expose any HTTP port or accept arbitrary connections.

## Session flow

1. Host opens RemoteLink → Start Host → copies Session ID
2. Viewer opens RemoteLink → Join as Viewer → shares screen
3. Viewer also runs `python agent.py` with the same Session ID
4. Host sees "⚡ AGENT CONNECTED — FULL CONTROL" in the UI
5. Host mouse/keyboard now controls the viewer's real desktop
