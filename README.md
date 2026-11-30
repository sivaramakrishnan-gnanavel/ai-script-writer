# AI Script Writer

Turn spoken scenes into editable screenplays. Review drafts and export them to Word.

## Quick start (Windows, macOS, Linux)

Install [Docker](https://docs.docker.com/get-docker/) with Compose **v2.24 or later** and Git. Start Docker Desktop on Windows or macOS. On Linux, start Docker Engine and use the Compose plugin. Use Linux containers on Windows.

Clone the repo and run these commands from a terminal. If you already cloned it, start in the directory containing `docker-compose.yml`.

```sh
git clone https://github.com/sivaramakrishnan-gnanavel/ai-script-writer.git
cd ai-script-writer
docker compose up --build
```

**Open [http://localhost:8000](http://localhost:8000).** Leave the terminal running. The first build downloads dependencies and can take a few minutes. **The sample works without an API key or a `.env` file.**

Choose **Open writing studio**, then **Explore workflow** on a completed sample. Browse narration, screenplay, review, and reports.

To stop, press **Ctrl+C**, then run `docker compose down` from the same directory.

> For automated runners: from the repository root, run `docker compose up -d --build`. Poll `http://127.0.0.1:8000/` until it responds with HTTP 200 and the app HTML. Use `docker compose logs --tail=100 studio` if startup fails and `docker compose down` at teardown. The sample needs no credentials or interactive setup.

## Run without Docker

Install **Python 3.11**, **Node.js 22** (includes npm), and Git. Run these commands from the repository root.

### macOS, Linux, or Windows with WSL

Use a shell with GNU Make. In WSL, install the prerequisites inside WSL and run the commands there.

```sh
make setup PYTHON=python3.11
make serve
```

Open [http://localhost:8002](http://localhost:8002). Press **Ctrl+C** to stop.

For live frontend reload, use `make dev` or `make run` after setup and open [http://127.0.0.1:5181](http://127.0.0.1:5181). The API runs on port `8002`.

### Windows PowerShell

Use these commands with standard Windows Python and Node.js installations.

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe -m backend.server
```

Open [http://localhost:8000](http://localhost:8000). Press **Ctrl+C** to stop.

## Enable live AI (optional)

Create `backend/.env` from [`backend/.env.example`](backend/.env.example) only if you want live AI. Keep API keys private. If the file already exists, edit it in place.

```sh
# macOS, Linux, or WSL
cp backend/.env.example backend/.env
```

```powershell
# Windows PowerShell
Copy-Item backend/.env.example backend/.env
```

The default writing provider is OpenAI GPT-6 Luna (`AI_PROVIDER=openai`). Set `OPENAI_API_KEY` for primary writing and `GEMINI_API_KEY` for fallback. Gemini handles writing if the OpenAI key is missing or OpenAI returns a rate-limit or provider error. In the local workspace, an OpenAI key allows writing and translation beyond the studio trial limits. Provider quotas and charges still apply, and pilot accounts use their studio plan allowances. Set `AI_TRANSCRIPTION_PROVIDER=google` to use Gemini for uploaded images and audio.

After editing the file, restart the native server or run `docker compose up -d --force-recreate`. Browser dictation needs microphone permission and a browser that supports speech recognition. You can also type or paste text.

## Startup troubleshooting

| Symptom | What to do |
|---|---|
| Docker cannot connect to its daemon | Start Docker, then rerun `docker compose up --build`. |
| Port 8000 is occupied | Stop the process using it, or change the host-side port in `docker-compose.yml` and open that port. |
| Make fails or is unavailable on Windows | Use the Docker or PowerShell instructions above. |
| A live AI request asks for a key | Add a provider key and restart, or try the sample workflow. |

## Submission materials

[Pitch PDF](docs/AI-Script-Writer-Hackathon-Submission.pdf) · [Editable deck](docs/AI-Script-Writer-Hackathon-Submission.pptx) · [Demo video](docs/AI-Script-Writer-Hackathon-Demo.mp4)

## Data and pilot mode

Docker stores workspace data in the `studio-data` volume. Native runs use `backend/data/` by default. Set `MOVIELABS_DATA_DIR` to select a different directory. For pilot sign-in, set `MOVIELABS_PILOT=1` and use `docker compose exec studio python -m backend.cli.billing invite` to create an access code. Keep the code private.
