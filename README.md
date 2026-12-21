# NasaLogistic

Logistics and driver management platform for a live client: a web admin, an iOS and Android app for drivers, and a Node.js API, running on AWS in its own VPC built with Terraform.

`Node.js` `Express` `React` `React Native (Expo)` `PostgreSQL` `Redis` `AWS` `Terraform` `GitHub Actions`

## What's in this repository

| Folder | What it is |
| :--- | :--- |
| [`Backend/`](Backend) | Node.js + Express API: JWT auth with roles, PostgreSQL (AWS RDS), Redis for sign-in limits, Excel import and export, scheduled jobs, Zod validation |
| [`Frontend/`](Frontend) | Admin web app: React + Vite, Redux Toolkit, Tailwind CSS, Recharts |
| [`mobile/`](mobile) | Expo / React Native app for drivers, city admins and super admins |
| [`docs/infra/terraform/`](docs/infra/terraform) | The whole AWS setup as code, with `terraform test` |
| [`docs/infra/`](docs/infra) | Network plan, cutover, deploy and secret rotation runbooks, load test |

## Architecture

```mermaid
flowchart LR
  A[Admin web app] -->|HTTPS| C
  M[Driver app] -->|HTTPS| C
  subgraph VPC["VPC 10.20.0.0/16 · 2 availability zones"]
    C[Caddy · Let's Encrypt] --> N[Node.js API<br/>EC2 t4g.micro · Auto Scaling group]
  end
  N -->|VPC peering| R[(RDS PostgreSQL)]
  N --> X[(Redis)]
  N --> CW[CloudWatch alarms → SNS]
```

## Infrastructure highlights

- **Network:** own VPC with public, app and data subnets in two availability zones, route tables, security groups that allow only 80 and 443, network ACLs, an S3 gateway endpoint and VPC peering to the database's VPC. ALB, NAT gateway and flow logs are written but switched off by flags to keep cost down.
- **Compute:** Graviton `t4g.micro` on Amazon Linux 2023 in an Auto Scaling group that replaces an unhealthy instance, IMDSv2 required, encrypted gp3 disk, Caddy for HTTPS.
- **Access:** no SSH. Admins connect through SSM Session Manager.
- **State and safety:** Terraform state in a versioned, encrypted S3 bucket, provider locked to the account, IAM permission boundaries for the staging provisioner.
- **Monitoring and cost:** CloudWatch alarms (CPU, no instances, 5xx, unhealthy hosts) sent to email through SNS, plus an AWS budget.
- **Right-sizing:** a load test on a real `t4g.micro` and `db.t3.micro`, with production-sized fake data (786 drivers, 1.1M deliveries), kept driver p95 at 7 to 14 ms. Details in [`docs/infra/loadtest`](docs/infra/loadtest).

The move from the old Ubuntu server to this setup happened on 24 November 2026: [`docs/infra/VPC_MIGRATION.md`](docs/infra/VPC_MIGRATION.md).

## CI

GitHub Actions runs on every pull request to `develop`: commit message checks, frontend lint, build, tests and dependency audit, mobile unit tests and build configuration checks, and backend tests. CI uses a read-only token and no secrets.

## Run it locally

```bash
# API
cd Backend && cp .env.example .env   # fill in your own values
npm install && npm run dev

# Admin web app
cd Frontend && npm install && npm run dev

# Mobile app
cd mobile && cp .env.example .env && npm install && npx expo start
```

More in [`docs/PROJECT_GUIDE.md`](docs/PROJECT_GUIDE.md). Before contributing, read [`CONTRIBUTING.md`](CONTRIBUTING.md): every pull request targets `develop`.

## Team

Main contributors: [Jayasoorya Suryadas](https://github.com/jsurya114) and [Jasil Meledath](https://github.com/jasilmeledath). Who owns which area is in [`docs/OWNERSHIP.md`](docs/OWNERSHIP.md).
