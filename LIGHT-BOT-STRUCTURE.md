# Light Bot

This repository is intended to hold separate projects in isolated folders.

## Projects

- `Alert-Bot/` — Star Cineplex Telegram ticket/seat alert bot (existing project; preserve its current code and Render setup).
- `Kotha-Chat/` — Kotha, anonymous random 1-on-1 stranger text chat project.

Each project should keep its own package.json, deployment configuration, environment variables, and data directory. Removing `Kotha-Chat/` should not affect `Alert-Bot/`.

## Important
The repository is currently named `Siam-Cineplex-Alert-Bot`. Rename it to **Light-Bot** in GitHub repository Settings → General → Repository name. GitHub normally redirects old repository URLs, but check any Render/GitHub integration after renaming.
