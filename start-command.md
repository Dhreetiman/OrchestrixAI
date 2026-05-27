
START -> docker compose -f infra/docker-compose.yml up --build

Docker DOWN -> docker compose -f infra/docker-compose.yml down

Backend RESTART -> docker compose -f infra/docker-compose.yml restart backend

Frontend RESTART -> docker compose -f infra/docker-compose.yml restart frontend