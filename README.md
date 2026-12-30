# LaPrizza - Integrative Project (LEI-ISEP)

## Project Overview
LaPrizza is a modern pizza restaurant information system developed as the 5th-semester Integrative Project for the Informatics Engineering Bachelor's Degree at ISEP. 

The system supports the business and operational processes of the restaurant, from customer management and pizza configuration to order processing and kitchen scheduling.

## Website

The web application is deployed at <http://vs814.dei.isep.ipp.pt> (staging environment) and <https://vs-gate.dei.isep.ipp.pt:10944> (production environment).

> **Note:** the staging environment website can only be accessed from within the DEI network. When off campus, connect to the DEI VPN first.

## System Modules
The project integrates four main technological areas:
* **Web Application:** A React single-page application, the interface for every role (identity, catalogue, stock, orders, kitchen configuration, planning), over a Node.js, Express and MongoDB back end.
* **3D Visualization:** The kitchen and its assembly line in WebGL, with Three.js and React Three Fiber, including the playback of the preparation plan. It is part of the web application.
* **Artificial Intelligence:** A Prolog service that calculates the Bill of Materials (BOM), the requirements planning and the preparation schedule of the kitchen.
* **Systems Administration:** Automated deployment, network restrictions, database backups and the shared folder of the DEI virtual machines.

## Architecture & Engineering Practices
* **Architecture:** Domain-Driven Design (DDD). Domain and business rules are isolated from presentation and persistence mechanisms.
* **Documentation:** Architecture follows the C4 model and its views. Most diagrams are in Mermaid ([ADR-0008](docs/adr/0008-migrate-architectural-documentation-from-plantuml-to-mermaid.md)); some of the most recent ones in `docs/flows`, `docs/analysis` and `docs/adr` are in PlantUML. Decisions are recorded as ADRs in [`docs/adr`](docs/adr).
* **Testing:** Unit tests use the test runner and the mocks of Node.js (`node:test`), with no external mocking library ([ADR-0033](docs/adr/0033-mock-based-unit-testing.md)). There are also integration tests, `.http` test flows and Playwright E2E tests.
* **API:** Business functionality is exposed via a versioned REST API, described in OpenAPI. The current version is `v2`; `v1` is deprecated but still available.

## Repository Structure
This repository contains the different applications, modules, and documentation developed throughout the semester. 

| Path | Content |
| :--- | :--- |
| [`backend`](backend) | REST API in Node.js: `src` in the layers `api`, `application`, `domain` and `infrastructure`, plus migrations, seeds and tests |
| [`frontend`](frontend) | Web application (React and Vite), including the 3D viewer. See its [README](frontend/README.md) |
| [`ai-scheduling`](ai-scheduling) | AI service in Prolog, with its tests, fixtures and benchmark |
| [`deploy`](deploy) | Deployment scripts, nginx, systemd, network allowlist, backups, Samba share and production files |
| [`docs`](docs) | Design and C4 views, domain analysis, ADRs, documentation of each feature (`flows`) and the reports of the other subjects |
| `dev.sh`, `dev-flows.sh` | Start the three applications ([Run everything](#run-everything)) |
| `run-flows.sh` | Runs the test flows in a temporary database ([Test flows](#run-the-test-flows-in-a-temporary-database)) |
| `docker-compose.yml` | Local Mailpit and Redis |

## Setup and Development Environment

There is no `package.json` in the root: `backend` and `frontend` are installed and run separately.

### Requirements

| Tool | Minimum | Recommended | Used for |
| :--- | :--- | :--- | :--- |
| Node.js, with npm | 22.13.0 (22.22 for the integration tests) | 24 LTS, the version of the servers | Back end and front end |
| SWI-Prolog, with `swipl` in the PATH | 9 | 11 | AI service |
| Docker, with Compose v2 | - | Latest version | Mailpit, Redis, integration tests and test flows |
| Git | - | Latest version | Repository; on Windows it includes Git Bash |
| MongoDB | - | MongoDB Atlas, or a 7.0 server as in the tests | Database, through a connection string |

| System | Versions | Terminal for the commands of this README |
| :--- | :--- | :--- |
| Windows | 11 23H2 or later, with WSL 2.1.5 or later (for Docker Desktop) | Git Bash |
| macOS | 14 or later (for Docker Desktop, which supports the three latest major versions) | Terminal |
| Linux | Ubuntu 24.04 LTS or 26.04 LTS; other distributions need the same tools | Any Bash terminal |

The unit tests, the Prolog tests and the test flows were last checked on macOS 27.3 (Apple Silicon) with Node.js 26.15.1, SWI-Prolog 11.1.2 and Docker 29.10.2.

### Install the tools

Install them once, then follow the same steps on the three systems, from [Install the project](#install-the-project) on.

#### Windows

In PowerShell:

```powershell
wsl --install
winget install -e --id Git.Git
winget install -e --id OpenJS.NodeJS.24
winget install -e --id SWI-Prolog.SWI-Prolog
winget install -e --id Docker.DockerDesktop
```

Restart the computer and open Docker Desktop. Then, in Git Bash, add SWI-Prolog to the PATH and open a new Git Bash window:

```bash
echo 'export PATH="$PATH:/c/Program Files/swipl/bin"' >> ~/.bashrc
```

#### macOS

With [Homebrew](https://brew.sh):

```bash
brew install git node@24 swi-prolog
brew install --cask docker-desktop
echo "export PATH=\"$(brew --prefix node@24)/bin:\$PATH\"" >> ~/.zshrc
```

Open Docker Desktop and a new terminal window.

#### Linux (Ubuntu)

```bash
sudo apt update && sudo apt install -y git curl software-properties-common
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo add-apt-repository -y ppa:swi-prolog/stable
sudo apt install -y nodejs swi-prolog
```

Install Docker Engine and its Compose plugin with the [official instructions](https://docs.docker.com/engine/install/ubuntu/). To use Docker without `sudo`, which `run-flows.sh` needs, run this, then log out and in again:

```bash
sudo usermod -aG docker $USER
```

#### Check the versions

```bash
node -v && npm -v && swipl --version && docker --version && docker compose version
```

### Install the project

```bash
(cd backend && npm ci)
(cd frontend && npm ci)
docker compose up -d mailpit    # local e-mail: http://localhost:8025
```

Redis is an optional cache. To use it, run `docker compose --profile cache up -d redis` and set `REDIS_URL=redis://localhost:6379` in `backend/.env`.

### Configure

Copy the example files and adjust them. Never commit `.env`.

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
cp ai-scheduling/.env.example ai-scheduling/.env
```

Main variables of `backend/.env`. The other ones (sessions, attempt limits, e-mail, external login) are explained in [`backend/.env.example`](backend/.env.example).

| Variable | Default | Description |
| :--- | :--- | :--- |
| `JWT_SECRET` | _(mandatory)_ | Secret of the access tokens |
| `MONGODB_URI` | _(mandatory)_ | Database connection string |
| `MONGODB_DB_NAME` | `laprizza` | Database name |
| `SEED_MANAGER_PASSWORD` | _(mandatory in an empty database)_ | Password of the first account, `admin@laprizza.pt` |
| `NODE_ENV` | `development` | `development`, `production` or `test` |
| `PORT` | `3000` | Port the HTTP server listens on |
| `CORS_ORIGIN` | `http://localhost:4200` | Allowed CORS origin(s), comma-separated |
| `APP_BASE_URL` | `http://localhost:4200` | Address of the web application, used in the e-mail links |
| `AI_SERVICE_URL` | `http://127.0.0.1:5000` | Address of the AI service |
| `AI_SERVICE_KEY` | _(none)_ | Key shared with the AI service, at least 32 characters. Without it, the planning calculations answer 503. Not in the example file |
| `SHARED_DIR` | _(none)_ | Folder of the shared resources. The example has the path of the VM; locally use `../shared-data` |
| `REDIS_URL` | _(none)_ | Redis cache; without it there is no cache |

`AI_SERVICE_KEY` must have the same value in `backend/.env` and `ai-scheduling/.env`. This command generates one:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The variables of the front end are in its [README](frontend/README.md#configuration), and those of the AI service in [`ai-scheduling/.env.example`](ai-scheduling/.env.example).

### Prepare the database

Run these in `backend`. They write to the database of `MONGODB_URI`, so agree with the team before running them on the shared one.

```bash
npm run migrate:status                # applied and pending migrations
npm run migrate:up                    # apply the pending ones
npm run seed:menu -- --confirm        # full menu of the restaurant
npm run seed:ai01-demo -- --confirm   # demo data for the BOM and the planning
npm run seed:dev-users -- --confirm   # one account per role; needs SEED_DEV_PASSWORD
```

`seed:dev-users` refuses production, and also remote databases unless `--allow-remote` is added.

When it starts, the back end creates what is missing of the first account, the pizza component types, the kitchen configurations and the Privacy Policy.

### Run everything

From the root of the repository, in Git Bash on Windows or in the terminal on macOS and Linux. It starts the AI service, the back end and the front end in one terminal, and Ctrl+C stops the three.

```bash
./dev.sh          # back end with npm run dev
./dev-flows.sh    # back end with npm run dev:flows, to run the .http flows by hand
```

It needs `npm ci` in `backend` and `frontend`, SWI-Prolog in the PATH and `backend/.env`. `dev-flows.sh` also needs `backend/test-flows/.env.flows`, which is not in the repository. Create it with:

```
RATE_LIMIT_ENABLED=false
SHARED_DIR=../shared-data
```

| Service | Address |
| :--- | :--- |
| Web application | <http://localhost:4200> |
| API | <http://localhost:3000/api/v2> |
| API health check | <http://localhost:3000/api/v2/health> |
| API documentation (Swagger UI) | <http://localhost:3000/api/v2/docs> |
| AI service health check | <http://127.0.0.1:5000/health> |
| Mailpit | <http://localhost:8025> |

### Run one application

| Application | Folder | Command |
| :--- | :--- | :--- |
| Back end | `backend` | `npm run dev` (reads `.env` and restarts on file changes) |
| Front end | `frontend` | `npm run dev` |
| AI service | `ai-scheduling` | `./start-server.sh`, or `swipl server.pl` on Windows without Git Bash |

On Windows without Git Bash, `dev.sh` does not work: open three PowerShell windows and run one of these commands in each folder.

`npm start`, in `backend`, does not read `.env`: it only uses the variables already set in the environment, as on the servers.

API errors are returned in a single JSON format, with an optional `details` field:

```json
{ "error": { "status": 404, "code": "NOT_FOUND", "message": "Route not found: GET /api/v2/x" } }
```

## Testing

| What | Folder | Command | Needs |
| :--- | :--- | :--- | :--- |
| Back-end unit tests | `backend` | `npm test` | - |
| Back-end coverage | `backend` | `npm run test:coverage` | - |
| Back-end integration tests | `backend` | `npm run test:integration` | Docker (MongoDB in Testcontainers) |
| Test flows (`.http`) | `backend` | `npm run test:flows` | See [below](#run-the-test-flows-in-a-temporary-database) |
| Unit tests and test flows | `backend` | `npm run test:all` | The same as the test flows |
| Front-end unit tests | `frontend` | `npm test` | - |
| Front-end E2E tests | `frontend` | `npm run test:e2e` | Chromium (`npx playwright install chromium`, with `--with-deps` on Linux); the API is simulated |
| AI service tests | `ai-scheduling` | `./run-tests.sh` | SWI-Prolog |

`npm run lint` checks the code style in `backend` and in `frontend`.

`swipl benchmark/ai12_benchmark.pl`, in `ai-scheduling`, repeats the benchmarks of the scheduling heuristics in about 3 minutes and replaces the committed results and plots. Close other programs first, because they change the times. See [One Command for Every Benchmark](docs/flows/ai-preparation-scheduling/benchmark-command.md).

### Run the test flows in a temporary database

`run-flows.sh` runs the `.http` test flows without the shared database. Each full run of the flows leaves unfinished orders, and the planner only plans the 200 oldest ones, so on a shared database the flows end up failing because their new pizzas are left out of the plan.

```bash
./run-flows.sh                                 # all the flows
./run-flows.sh orders preparation-execution    # only the flows whose file starts like this
```

It starts MongoDB in Docker, the back end on port 3100 and the AI service on port 5100, applies the migrations and the seeds, runs the flows and removes everything at the end. It shows the failures and writes the full output to `backend/test-flows-output.txt`. `dev.sh` can stay running. `npm run test:flows` and `npm run test:flows:log`, in `backend`, run the same script. `npm run test:flows:shared` sends the flows to the API on port 3000 and leaves their data in its database, so do not use it with the shared one. It needs `npm ci` in `backend`, `backend/.env`, SWI-Prolog, Docker, curl and Mailpit (`docker compose up -d mailpit`).

## Deployment

The staging VMs fetch `main` from GitHub every 30 minutes, validate the new version, publish it and go back to the previous one if it is not healthy. Production uses the same scripts and can publish a submission tag instead. See [Automated deployment](docs/sys-admin/sprint-2/automated-deployment/automated-deployment.md), [Production environment](docs/sys-admin/sprint-2/production-environment.md) and [ADR-0034](docs/adr/0034-pull-based-deployment-from-the-staging-vm.md).

## Project Management and Development Processes
 
This section describes the processes adopted by the team to manage and develop the project. The work is tracked in GitHub Projects, where every User Story (US) has a linked issue.
 
### Definition of Ready (DoR)
 
A User Story can enter a sprint only when:
1. It has a unique ID (e.g. `BCK01`) and a title, and a GitHub issue exists for it on the project board.
2. Its description is clear and its acceptance criteria are verifiable.
3. Its dependencies on other User Stories are identified and none of them blocks the start of the work.
4. It was estimated by the team (see [Estimates](#estimates)).
5. It is small enough to be completed within one sprint.
6. Open questions about the requirements were clarified with the teaching staff.
*(Note to team: this is a proposal. Adjust it to what you agree on.)*
 
### Definition of Done (DoD)
 
#### General
1. All acceptance criteria of the user story are met and verifiable.
2. Unit tests written and passing: coverage of domain and controller packages >= 90%.
3. Unit tests strictly use the **Node.js mocks** (`node:test`), with no external mocking library ([ADR-0033](docs/adr/0033-mock-based-unit-testing.md)).
4. Code reviewed by the designated peer tester before merging.
5. No broken build — every commit leaves the system in a valid, compilable, and testable state.
6. Documentation updated in `/docs`, matching the code, with the C4 views and new diagrams in **Mermaid** ([ADR-0076](docs/adr/0076-ball-and-socket-notation-in-mermaid.md)).
7. User story closed in GitHub Projects with linked issue, pull request, and commit references.
8. No unresolved technical doubts related to the implementation.
9. Bootstrap scripts updated if the US requires initial data (e.g., initial Pizza Component Types in `BCK07`).
### Scrum Ceremonies
 
| Ceremony | Purpose | Frequency and duration | Output |
|:---:|:---:|:---:|:---:|
| **Daily Meetings** | Share what was done, what will be done and any blockers. | Every working day, max. 15 min | Blockers identified and assigned. |
| **Sprint Planning** | Select the User Stories for the sprint, estimate them and split them into tasks. | Start of each sprint | Sprint backlog and sprint goal. |
| **Refinement** | Clarify, split and estimate upcoming User Stories so they meet the DoR. | Once per sprint | Backlog items that are ready. |
| **Sprint Review** | Check the delivered work against the sprint goal. | End of each sprint | Accepted User Stories. |
| **Retrospective** | Reflect on how the team worked and agree on improvements. | End of each sprint, after the review | Improvement actions for the next sprint. |
 
 
### Estimates
 
* User Stories are estimated by the whole team using **cards** (High, Medium, Low), through planning poker.
* When estimates differ, the team discusses the reasons and votes again until it reaches a consensus.
* A User Story estimated above Medium is split into smaller ones before entering a sprint.
* The final estimate is recorded on the issue in GitHub Projects.
 
### Branch Strategy
 
The team works with short-lived branches created from `main`:
 
* `main`: stable code only. It receives each User Story through its pull request, and the delivered state of each sprint is tagged as `sprint-N-submission`.
* `feat/<US-ID>-<short-description>`: one branch per User Story (e.g. `feat/BCK18-execution-history`).
* `fix/<US-ID>-<short-description>`: bug fixes.
* `docs/<short-description>`: changes limited to documentation.
Branches are short-lived and deleted after the merge.

  
### Branch Protection
 
The rules below apply to `main`:
 
* No direct pushes. All changes arrive through a pull request.
* At least one approving review before merging.
* The build and the automated tests must pass before merging.
* The branch must be up to date with its base branch before merging.
* Force pushes and branch deletion are disabled.

 
### Pull Requests
 
* One pull request per User Story, targeting `main`.
* The title follows the Conventional Commits format (e.g. `feat(BCK01): add user authentication`).
* The description links the issue (`Closes #<issue>`), summarises the change and states how it was tested.
* The pull request is reviewed and approved by the designated peer tester, as required by the DoD.
* Before requesting a review, the author confirms the [Definition of Done](#definition-of-done-dod) checklist.
* Review comments are resolved before merging.
* The merge is done only when the branch protection conditions are met.
 
### Conventional Commits
 
All commit messages follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0) specification:
 
```
<type>(<scope>): <description>
 
[optional body]
 
[optional footer(s)]
```
 
* **type:** `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `build`, `ci`, `chore`, `perf` or `revert`.
* **scope (optional):** the User Story ID or the module affected (e.g. `BCK01`, `backend`, `docs`).
* **description:** short, in the imperative, in lowercase and without a final full stop.
* **footer:** issue references (e.g. `Refs #12`) and breaking changes (`BREAKING CHANGE: ...`, or `!` after the type or scope).
Examples:
 
```
feat(BCK01): add user registration endpoint
fix(BCK01): reject duplicate emails on registration
test(BCK01): add unit tests for user registration
docs: add domain model diagram for users
```
 
## Sprint 3 Focus
The current iteration covers the planning and the preparation of the orders:
* Orders, kitchen resources and preparation definitions (BCK12, BCK13).
* Preparation plans, their amendments and the execution of the preparation, with its progress and history (BCK14 to BCK18).
* Preparation scheduling in Prolog, replanning when the kitchen changes, the study of the exhaustive search and the scheduling heuristics (AI07, AI08, AI10, AI12).
* Order and planning pages, with the preparation plan played in the 3D viewer (WEB08, WEB10, WEB11, VIS08, VIS09).
* Production backups, authenticated shared folder and Privacy Policy (SYS13, SYS17, GDP04).
