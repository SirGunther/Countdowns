# Minimal Countdown Web App

A modern, minimalist countdown web app built with Node.js, Express, and vanilla JS. Supports easy event logging, editing, deleting, and groups by type (Birthdays, General, Home Maintenance).

## Features

- **Minimalist, dark-mode UI** (colors inspired by ChatGPT)
- **Create, read, update, delete** (CRUD) event dates
- Events grouped by type: Birthdays, General, Home Maintenance (easy to extend)
- Runtime data stored locally under `data/`
- Events displayed from soonest to latest

## Setup

### 1. Clone/download this repository

### 2. Install Node.js (if not already)

Download from: https://nodejs.org/

### 3. Install dependencies

Open a terminal in your project folder and run:

```bash
npm install
```

### Run

```bash
npm start
```

The app reads and writes local data files under `data/` by default:

- `data/events.json`
- `data/event-notes.json`
- `data/event-types.json`

Set `DATA_DIR` to use a different data directory for tests or custom runs.

### Run tests

```bash
npm test
```

### Clean up OneDrive conflict JSON files

Dry-run cleanup for machine-specific OneDrive conflict files such as `events-PDLP-D362HS3.json`:

```bash
npm run data:cleanup-conflicts
```

Move detected conflicts into `data/onedrive-conflicts/<timestamp>/`:

```bash
npm run data:cleanup-conflicts -- --apply
```

## Event Type ID migration

This app supports stable event-type IDs so renaming a type does not break existing event links.

### Migrate data

```bash
npm run migrate:type-ids
```

Optional safe fallback for unmatched event types:

```bash
node scripts/migrate-event-type-ids.js migrate --fallback-other
```

The migration creates paired backups before any write under the active data directory:

`data/migration-backups/event-type-id-migration-<runId>/`

- `01-event-types.pre-migration.json`
- `02-events.pre-migration.json`
- `migration-report.json`
- `restore-instructions.txt`

### Rollback

```bash
node scripts/migrate-event-type-ids.js rollback --backup-dir "<full path to backup folder>"
```

### Ideas
See Workboard > Projects > Countdowns (Personal)
