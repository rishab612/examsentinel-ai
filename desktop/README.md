# ExamSentinel AI desktop client

This is the Windows/macOS examination client. It opens the hosted exam in a
kiosk-style, isolated Electron window, performs an explicit preflight check for
known meeting, recording, chat, and remote-access applications, and adds the
`X-ExamSentinel-Desktop: 1` header used by the production launch gate.

The process check is intentionally an allow/deny preflight, not hidden
surveillance: the client lists matching process names and asks the candidate to
close them. It never kills arbitrary processes or reads files.

## Local test

```text
npm install
npm start
```

Set `EXAM_ORIGIN` to a local or preview URL when needed.

## Build installers

```text
npm run dist:win
npm run dist:mac
```

Unsigned installers are suitable for internal testing. Public Windows and
macOS distribution requires code-signing credentials and, for macOS, Apple
notarization.
