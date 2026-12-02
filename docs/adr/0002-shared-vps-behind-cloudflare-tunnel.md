# Hosted on the CRM's VPS behind a Cloudflare Tunnel, with its own database

Status: accepted, 2026-12-01

Solvix runs on the VPS in Nepal that already runs the consultancy CRM (2 processors, 4 GB of memory, 50 GB of disk), deployed the same way: images built by CI and pulled from GitHub's registry, a deploy script that switches versions only when the new one is healthy and goes back if it is not, a Cloudflare Tunnel with no open inbound ports, and scheduled database backups. Solvix has its own PostgreSQL container and its own compose project, so neither product can affect the other's data or deploys.

## Consequences

- The CRM reserves about 1.3 GB. Solvix's containers have memory limits that fit in the rest, and nothing heavy runs on the server: Marking and speech-to-text run at the AI Provider, Listening video streams from YouTube, and files go straight between the browser and Cloudflare R2.
- Launch is sized for 50 to 100 Students in a test at the same moment, confirmed by a load test before Release 1 goes live.
- It is one server. If it is down, Solvix is down. Growing means, in order: a bigger server, the database on its own server, a second copy of the application. The application keeps no state in memory so that each step is a hosting change, not a code change.
