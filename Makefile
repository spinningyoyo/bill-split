.PHONY: install build serve dev test screenshots

install:  ## Install Python and JS dependencies
	cd backend && uv sync
	cd frontend && npm install

build:  ## Build the frontend into frontend/dist
	cd frontend && npm run build

serve: build  ## Everyday use: one server on your Wi-Fi at port 8000 (open the printed URL on your phone)
	cd backend && uv run bill-split

dev:  ## Development: API with auto-reload on :8000, Vite with hot reload on :5173
	@trap 'kill 0' INT TERM EXIT; \
	(cd backend && BILL_SPLIT_FRONTEND=/dev/null uv run uvicorn bill_split_backend.main:app --reload --port 8000) & \
	(cd frontend && npm run dev) & \
	wait

test:  ## All tests and the type check
	shasum -a 256 -c --quiet ink.sha256
	cd backend && uv run pytest -q
	cd frontend && npm test && npm run typecheck

screenshots: build  ## Re-take the user guide's screenshots and GIF (docs/images/); needs Google Chrome
	cd backend && uv run --with playwright --with pillow python ../scripts/capture_guide.py
