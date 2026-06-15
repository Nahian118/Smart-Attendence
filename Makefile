.PHONY: dev build seed test down logs migrate models

dev:
	docker compose up --build

down:
	docker compose down

seed:
	docker compose exec backend python seed.py

test:
	cd backend && python -m pytest -q

logs:
	docker compose logs -f backend

models:
	cd edge && bash models/download_models.sh

build-prod:
	docker compose -f docker-compose.yml build

deploy-k8s:
	kubectl apply -f infra/k8s/
