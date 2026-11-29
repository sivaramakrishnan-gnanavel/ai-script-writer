.DEFAULT_GOAL := help
PYTHON ?= python3
VENV ?= .venv
PY := $(if $(wildcard $(VENV)/bin/python),$(VENV)/bin/python,$(PYTHON))
PORT ?= 8002
WEB_PORT ?= 5181

.PHONY: help setup build run dev serve backend frontend invite billing-report

help: ## List available commands
	@awk 'BEGIN {FS=":.*## "} /^[a-z0-9-]+:.*## / {printf "  make %-15s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

setup: ## Install locked frontend packages and Python runtime dependencies
	$(PYTHON) -m venv "$(VENV)"
	"$(VENV)/bin/python" -m pip install -r backend/requirements.txt
	npm --prefix frontend ci

build: ## Type-check and build React
	npm --prefix frontend run build

run: dev ## Start the frontend and API together

serve: build ## Build and serve the entire app from FastAPI
	HOST=127.0.0.1 PORT=$(PORT) "$(PY)" -m backend.server

backend: ## Start FastAPI only
	HOST=127.0.0.1 PORT=$(PORT) "$(PY)" -m backend.server

frontend: ## Start Vite with live reload
	MOVIELABS_API_PORT=$(PORT) npm --prefix frontend run dev -- --host 127.0.0.1 --port $(WEB_PORT) --strictPort

dev: ## Run FastAPI and Vite together; Ctrl+C stops both
	@set -eu; api_pid=; web_pid=; \
	cleanup() { for pid in "$$api_pid" "$$web_pid"; do if [ -n "$$pid" ]; then kill "$$pid" 2>/dev/null || :; fi; done; wait || :; }; \
	trap cleanup EXIT; trap 'exit 130' INT TERM; \
	printf 'Frontend: http://127.0.0.1:%s/\nAPI docs: http://127.0.0.1:%s/docs\n' "$(WEB_PORT)" "$(PORT)"; \
	HOST=127.0.0.1 PORT=$(PORT) "$(PY)" -m backend.server & api_pid=$$!; \
	MOVIELABS_API_PORT=$(PORT) frontend/node_modules/.bin/vite frontend --host 127.0.0.1 --port $(WEB_PORT) --strictPort & web_pid=$$!; \
	while kill -0 "$$api_pid" 2>/dev/null && kill -0 "$$web_pid" 2>/dev/null; do sleep 1; done; \
	if ! kill -0 "$$api_pid" 2>/dev/null; then wait "$$api_pid"; else wait "$$web_pid"; fi

invite: ## Create a pilot access code
	"$(PY)" -m backend.cli.billing invite

billing-report: ## Show month-to-date billing and estimated model usage costs
	"$(PY)" -m backend.cli.billing report

.PHONY: quality-setup format format-check lint quality sonar

quality-setup: ## Install developer formatting and lint tools
	$(PYTHON) -m venv "$(VENV)"
	"$(VENV)/bin/python" -m pip install ruff==0.16.10
	npm --prefix frontend ci

format: ## Format application sources in place
	"$(PY)" -m ruff format backend
	cd frontend && ./node_modules/.bin/prettier --write src vite.config.ts

format-check: ## Check formatting without modifying files
	"$(PY)" -m ruff format --check backend
	cd frontend && ./node_modules/.bin/prettier --check src vite.config.ts

lint: ## Check Python code and run the frontend TypeScript configuration
	"$(PY)" -m ruff check backend
	cd frontend && ./node_modules/.bin/tsc --noEmit

quality: format-check lint ## Run local quality checks

sonar: ## Analyze with SonarScanner CLI (requires configured server and SONAR_TOKEN)
	sonar-scanner
