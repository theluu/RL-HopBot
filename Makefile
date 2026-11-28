# HopBot RL — common commands. Needs Miniforge (brew install --cask miniforge) and Node 20+.
CONDA ?= $(firstword $(shell command -v conda) $(wildcard /usr/local/Caskroom/miniforge/base/bin/conda /opt/homebrew/Caskroom/miniforge/base/bin/conda))
ENV   ?= hopbot
PY    ?= $(CONDA) run --no-capture-output -n $(ENV) python
API_PORT ?= 8766
MINUTES ?= 120

.PHONY: setup dev server test verify static train

setup:  ## create the Python env and install the web dependencies
	$(CONDA) env create -f environment.yml -y || $(CONDA) env update -f environment.yml
	cd web && npm ci

dev:    ## live demo: API on :$(API_PORT) + web on http://localhost:5174
	@trap 'kill 0' EXIT; \
	$(PY) -m uvicorn server.app:app --port $(API_PORT) & \
	cd web && API_PORT=$(API_PORT) npm run dev

server:
	$(PY) -m uvicorn server.app:app --port $(API_PORT)

test:
	$(PY) -m pytest
	cd web && npm test

verify: ## score every level from 10 shifted starts; fails unless all 8 are cleared
	$(PY) scripts/verify.py

static: ## record all levels and build the static site into site/
	$(PY) scripts/build_static.py
	$(PY) scripts/build_journey.py
	$(PY) scripts/export_parity.py
	$(PY) scripts/export_deepdive.py
	cd web && npm run build
	rm -rf site && cp -R web/dist site
	@echo "Static site in site/ — try: python3 -m http.server -d site 8080"

train:  ## e.g. make train MINUTES=120  (add ARGS="--resume" to continue)
	caffeinate -i $(PY) train.py --minutes $(MINUTES) $(ARGS)
