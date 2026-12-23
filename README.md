# Cloud Task API

A containerised REST API built to practise the full cloud delivery path:
**Node.js/Express → Docker → Kubernetes → GitHub Actions CI**, with documented
steps for running it on **AWS EC2**.

> Status: runs and is tested locally. The EC2/Kubernetes steps below are the
> deployment procedure; screenshots will be added once deployed to a live
> environment (see [Screenshots](#screenshots)).

## Architecture

```mermaid
flowchart LR
    Client[Client / curl] -->|HTTP :80| SVC[Kubernetes Service<br/>LoadBalancer]
    SVC --> POD1[Pod: cloud-task-api<br/>Express :3000]
    SVC --> POD2[Pod: cloud-task-api<br/>Express :3000]
    CM[ConfigMap<br/>PORT, NODE_ENV] -. envFrom .-> POD1
    CM -. envFrom .-> POD2
    GH[GitHub Actions CI<br/>test + docker build + smoke test] -->|image| REG[(Container registry<br/>e.g. Amazon ECR)]
    REG --> POD1
    REG --> POD2
```

Single-instance alternative (no Kubernetes): the same Docker image runs
directly on an EC2 instance — see [Deploy on AWS EC2](#deploy-on-aws-ec2).

## API

| Method | Route          | Description                                  |
|--------|----------------|----------------------------------------------|
| GET    | `/health`      | Liveness check (Kubernetes liveness probe)   |
| GET    | `/ready`       | Readiness check (Kubernetes readiness probe) |
| POST   | `/tasks`       | Create a task `{title, description?, status?}` |
| GET    | `/tasks`       | List tasks, optional `?status=todo\|in-progress\|done` |
| GET    | `/tasks/:id`   | Get one task                                 |
| PATCH  | `/tasks/:id`   | Update title / description / status          |
| DELETE | `/tasks/:id`   | Delete a task (204)                          |

Invalid input returns `400` with an `errors` array; unknown tasks/routes
return `404`. Storage is in-memory by design for this project (see Roadmap).

## Run locally

Requires Node.js 20+.

```bash
npm ci
npm test        # 7 tests, Node's built-in test runner
npm start       # http://localhost:3000

curl localhost:3000/health
curl -X POST localhost:3000/tasks -H 'content-type: application/json' \
  -d '{"title":"Deploy to EC2"}'
```

## Run with Docker

```bash
docker build -t cloud-task-api:local .
docker run --rm -p 3000:3000 cloud-task-api:local
# or:
docker compose up --build
```

The image is based on `node:20-alpine`, installs production dependencies
only, runs as the unprivileged `node` user, and defines a `HEALTHCHECK`
against `/health`.

## Deploy on Kubernetes

```bash
# 1. Build and push the image to your registry (example: Amazon ECR)
docker build -t <account>.dkr.ecr.<region>.amazonaws.com/cloud-task-api:latest .
docker push <account>.dkr.ecr.<region>.amazonaws.com/cloud-task-api:latest

# 2. Point k8s/deployment.yaml at that image, then apply
kubectl apply -f k8s/configmap.yaml
kubectl apply -f k8s/deployment.yaml
kubectl apply -f k8s/service.yaml

kubectl get pods,svc
curl http://<load-balancer-hostname>/health
```

The Deployment runs 2 replicas with CPU/memory requests and limits,
liveness/readiness probes, and a non-root security context.

## Deploy on AWS EC2

1. Launch an EC2 instance (Amazon Linux 2023, `t3.micro` is enough for a demo).
2. Security group: allow SSH (22) from your IP only, and HTTP (80) — or
   3000 if you skip the port mapping below.
3. Install Docker on the instance:
   ```bash
   sudo dnf install -y docker
   sudo systemctl enable --now docker
   sudo usermod -aG docker ec2-user   # log out/in afterwards
   ```
4. Get the image onto the instance — either `git clone` this repo and
   `docker build -t cloud-task-api .`, or pull from Amazon ECR using an IAM
   role attached to the instance (preferred; no stored credentials).
5. Run it, mapping host port 80 to the container:
   ```bash
   docker run -d --restart unless-stopped -p 80:3000 cloud-task-api
   curl http://<instance-public-ip>/health
   ```
6. Terminate the instance when finished to avoid charges.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every push/PR to `main`:
install → unit/API tests → Docker image build → container smoke test
against `/health`.

## Screenshots

<!-- TODO: add after live deployment, e.g.
![API health check on EC2](docs/ec2-health.png)
![kubectl get pods](docs/k8s-pods.png)
![GitHub Actions run](docs/ci-run.png)
-->
_Placeholder — screenshots of the EC2/Kubernetes deployment and a green CI
run will be added here._

## Roadmap

- Persist tasks in DynamoDB or RDS instead of the in-memory store.
- Push images to ECR from CI and deploy automatically (CD).
- Add request logging/metrics and an Ingress with TLS.

## Author

Ganesh Katikala — MSc Cloud Computing, University of East London (expected Jan 2027).
