# AI Script Writer

AI Script Writer is a voice-first screenplay studio. Narrate a scene, edit the transcript and screenplay, review the draft, then export a Word document. The frontend uses React and Vite. FastAPI serves the UI and API, and SQLite stores the workspace.

Hackathon materials: [pitch deck](docs/AI-Script-Writer-Hackathon-Examples.pptx), [submission PDF](docs/AI-Script-Writer-Hackathon-Examples.pdf), and [76-second walkthrough](docs/AI-Script-Writer-Hackathon-Demo.mp4). The video uses actual app footage with sample narration.

## Quick start on Windows, macOS, or Linux

Use Docker Desktop in Linux-container mode on Windows or macOS, or Docker Engine with Compose v2 on Linux. Use Docker Compose 2.24 or newer.

```sh
docker compose up --build
```

Open [http://localhost:8000](http://localhost:8000). Choose **Open writing studio** for the local workspace. The app starts without an API key and shows a setup message in the studio when the configured provider is missing its key. Manual editing, review, and Word export work with existing or manually entered content.

Docker keeps projects in the `studio-data` volume. Use `docker compose down` to stop the app. Keep the volume when restarting or upgrading. The host port binds to loopback for local development.

## Add your own AI key

Copy `backend/.env.example` to `backend/.env` using your file explorer or one of these commands.

**macOS or Linux**

```sh
cp backend/.env.example backend/.env
```

**Windows PowerShell**

```powershell
Copy-Item backend/.env.example backend/.env
```

For Gemini writing assistance and image/audio uploads, set `AI_PROVIDER=google` and add your own `GEMINI_API_KEY`. The default model is `gemini-3.1-flash-lite`. Set `GEMINI_MODEL` if your account uses a different model.

For OpenAI writing assistance, set `AI_PROVIDER=openai` and add your own `OPENAI_API_KEY`. The default is `gpt-4.1-mini`. This mode uses local tools for source transcription unless compatible vision OCR is enabled with `AI_VISION=true`. Local OCR requires Tesseract and the language pack for the selected language. Local audio transcription requires `faster-whisper` and its model. The standard Docker image includes FFmpeg for measuring recording duration. For uploaded image and audio transcription out of the box, choose Gemini.

With Gemini selected, writing requests use OpenAI when its key is configured and Gemini has no key, hits its quota, or reports that the model is busy. The studio's own plan allowances apply before any provider call. Keep keys in the backend environment file. It is excluded from Git and the Docker build context.

After changing `backend/.env`, recreate the service:

```sh
docker compose up -d --force-recreate
```

Provider requests send the relevant content to the configured service and can incur usage charges. Live microphone dictation uses the browser speech service and requires browser support and microphone permission. You can also enter or paste narration in the transcript to try the workflow locally.

## Try the core workflow

1. Select **Explore workflow** on either completed sample to browse read-only narration, scripts, review comments, and reports. Choose **New movie** to make your own project.
2. Skip the optional upload, then narrate a scene or enter its transcript manually.
3. Complete narration and open the screenplay editor. Revise an action line or dialogue.
4. Review the draft, add a comment if needed, and generate a version.
5. In Reports, export the screenplay to Word.

## Native development

Install Python 3.11+, Node.js 22, and FFmpeg for audio uploads. Use two terminals.

**Backend**

```sh
python -m venv .venv
```

Activate the environment with `source .venv/bin/activate` on macOS/Linux or `.\.venv\Scripts\Activate.ps1` in Windows PowerShell. Then run:

```sh
python -m pip install -r backend/requirements.txt
python -m backend.server
```

**Frontend**

```sh
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5181
```

Open [http://127.0.0.1:5181](http://127.0.0.1:5181). The Vite proxy defaults to backend port 8000. Set `MOVIELABS_API_PORT` in the frontend terminal if you change the backend port.

On macOS/Linux with Make, `make setup` and `make dev` start both services. The Makefile defaults to backend port 8002 and frontend port 5181.

## Local data and pilot access

Native runs store data in `backend/data/`. Set `MOVIELABS_DATA_DIR` to move it. Stop the backend before copying the data directory for backup.

The default setup is a local workspace. The separate pilot sign-in requires `MOVIELABS_PILOT=1` and an access code. Generate a code with `docker compose exec studio python -m backend.cli.billing invite`, or run `python -m backend.cli.billing invite` in the native environment. Treat the returned code as a password.

Open [API docs](http://localhost:8000/docs) for the API, or [health status](http://localhost:8000/api/health) to check provider configuration without calling an AI model.
