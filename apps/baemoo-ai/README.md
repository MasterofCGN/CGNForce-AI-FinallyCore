# BaeMoo AI module

Standalone interface served at `/baemoo-ai` from CGN AI Center.

- ChatGPT-style navigation and chat shell.
- Model registry metadata draft (does not upload weights or load inference).
- Coding dataset selector (does not train or upload data).
- Runtime monitor reports unavailable values honestly.
- Eight coding-skill catalog entries.
- Google Labs Play with Putty external link (not embedded or API-integrated).
- Browser-local settings only.

## Not yet implemented
Chat inference, server-side email authentication, persistent model registry, model download/weight storage, training, plugin execution, and privileged system configuration. These require backend APIs, RBAC, audit events and approval gates. No third-party AI inference API is called.

The two user-supplied source files are preserved in the downloadable integration ZIP. The uploaded PawCore source had an empty shadow root in its standalone JS file; the integrated component here uses a valid canvas-based rendering implementation. The dashboard reference's simulated credits and WebSocket jobs are intentionally not shown as live data.
