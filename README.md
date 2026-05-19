# Camunda 8 Self-Managed - Docker Compose

## Usage

For end user usage, please check the offical documentation of [Camunda 8 Self-Managed Docker Compose](https://docs.camunda.io/docs/self-managed/setup/deploy/local/docker-compose/).

Project-specific compose files in this repository:

- `camunda-8-infra.yaml`: Camunda 8 infrastructure for the app runtime: Zeebe, Operate, Tasklist, Connectors, Optimize, Identity, Keycloak, Elasticsearch, Web Modeler, and `mailpit`.
- `lending-infra.yaml`: Lending application stack: `lending-postgres`, `lending-backend`, and `lending-frontend`.
- `docker-compose-core.yaml`: Lightweight Camunda 8 stack for local development.
- `docker-compose-web-modeler.yaml`: Standalone Web Modeler stack if you want to run it separately from `camunda-8-infra.yaml`.

## Local startup order

- `docker compose -f camunda-8-infra.yaml up -d`
- `docker compose -f lending-infra.yaml up -d`
- Or double-click `scripts/start-docker.cmd`

`lending-infra.yaml` attaches the app containers to the external `camunda-8-infra_camunda-platform` Docker network created by `camunda-8-infra.yaml`, so the Camunda stack should be started first.
