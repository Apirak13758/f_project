# SupportHub Backend

A TypeScript ElysiaJS server that exposes all Google Sheets data from the Device & Service Information spreadsheet as REST APIs.

## Prerequisites

- **Runtime**: Node.js 18+ or Bun
- **Google Cloud**: A project with Sheets API enabled and a service account key (`src/services/google.json`)
- **Spreadsheet**: The shared sheet at `GOOGLE_SHEETS_ID` containing all data sheets

## Installation

```bash
bun install   # or: npm install
```

## Configuration

Copy `.env.example` to `.env` and fill in the values. All required variables are documented below.

| Variable | Default | Description |
|----------|---------|-------------|
| `GOOGLE_SHEETS_ID` | — | The Google Spreadsheet ID (extracted from the URL) |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | — | Service account email for Sheets API auth |
| `GOOGLE_PRIVATE_KEY` | — | PEM-encoded private key for the service account |
| `PORT` | `3000` | HTTP server port |
| `HOST` | `0.0.0.0` | Bind address |
| `DEVICES_SHEET` | `Device` | Sheet name for device records |
| `SERVICES_SHEET` | `Services` | Sheet name for service records |
| `VLAN_SHEET` | `VLAN` | Sheet name for VLAN records |
| `PROFESSOR_SHEET` | `Professor` | Sheet name for professor records |
| `WIRED_MGMT_SHEET` | `WiredMGMT Network` | Sheet name for wired management records |
| `ALL_MGMT_SHEET` | `AllMGMT Server` | Sheet name for all-mgmt server records |
| `NEW_PUBLIC_SHEET` | `NEWPublic 72` | Sheet name for new public IP records |
| `UNIFI_SHEET` | `UniFi_Network` | Sheet name for UniFi network records |

## Running

### Development

```bash
bun run dev
# or: npm run dev
```

Server starts at `http://localhost:3000`. WebSocket available at `ws://localhost:3000/ws`.

### Production

```bash
npm run build   # compiles to dist/
npm start       # runs dist/index.js
```

## API Endpoints

All endpoints return `{ success, data }` on success and `{ success, error }` on failure.

### Summary

| Endpoint | Description |
|----------|-------------|
| `GET /health` | Health check with timestamp |
| `GET /api/v1/summary` | Record counts across all sheets |

### Sheets (each supports GET list, GET filter, GET by ID, POST add, PATCH update)

| Sheet | List | Filter | By ID | Add | Update |
|-------|------|--------|-------|-----|--------|
| Devices | `/api/v1/devices` | `/api/v1/devices/filter?vendor=TP-Link&status=Active` | `/api/v1/devices/:id` | `POST /api/v1/devices` | `PATCH /api/v1/devices/:id` |
| Services | `/api/v1/services` | `/api/v1/services/filter?owner=Deeptech` | `/api/v1/services/:id` | `POST /api/v1/services` | `PATCH /api/v1/services/:id` |
| VLANs | `/api/v1/vlans` | `/api/v1/vlans/filter?vlan=1000` | `/api/v1/vlans/:id` | `POST /api/v1/vlans` | `PATCH /api/v1/vlans/:id` |
| Professors | `/api/v1/professors` | `/api/v1/professors/filter?name=Sarayut` | `/api/v1/professors/:id` | `POST /api/v1/professors` | `PATCH /api/v1/professors/:id` |
| WiredMGMT | `/api/v1/wired-mgmt` | `/api/v1/wired-mgmt/filter?zone=MGMT` | `/api/v1/wired-mgmt/:id` | `POST /api/v1/wired-mgmt` | `PATCH /api/v1/wired-mgmt/:id` |
| AllMGMT | `/api/v1/all-mgmt` | `/api/v1/all-mgmt/filter?isActive=true` | `/api/v1/all-mgmt/:id` | `POST /api/v1/all-mgmt` | `PATCH /api/v1/all-mgmt/:id` |
| NEWPublic | `/api/v1/new-public` | `/api/v1/new-public/filter?vlan=381` | `/api/v1/new-public/:id` | `POST /api/v1/new-public` | `PATCH /api/v1/new-public/:id` |
| UniFi | `/api/v1/unifi` | `/api/v1/unifi/filter?device=Switch` | `/api/v1/unifi/:id` | `POST /api/v1/unifi` | `PATCH /api/v1/unifi/:id` |

### Filter Syntax

The `/filter` endpoint accepts any query parameter and performs case-insensitive substring matching on the corresponding field. Multiple parameters are AND-combined:

```
GET /api/v1/devices/filter?vendor=TP-Link&status=Active
# Matches records where vendor contains "tp-link" AND status contains "active"
```

## Architecture

### Sheet Services

Each sheet has its own service class in `src/services/sheets/`:

| File | Sheet | Rows (approx.) |
|------|-------|-----------------|
| `services.ts` | Services | 196 |
| `vlan.ts` | VLAN | 1,038 |
| `professor.ts` | Professor | 45 |
| `wiredMgmt.ts` | WiredMGMT Network | 511 |
| `allMgmtServer.ts` | AllMGMT Server | 1,531 |
| `newPublic.ts` | NEWPublic 72 | 256 |
| `unifi.ts` | UniFi_Network | 92 |

Each service extends `BaseSheetService` and implements:
- `getAll()` — reads all rows with header mapping
- `getById(id)` — finds a record by its ID field
- `add(record)` — appends a new row
- `update(id, updates)` — writes back to the specific row
- `filter(filters)` — case-insensitive substring matching

### Data Flow

```
Google Sheet (source of truth)
  ↓ readSheet() with header mapping
Service class → typed records
  ↓ REST endpoints
Client API consumers
```

## Google Sheets Setup

1. Create a Google Cloud project and enable the **Google Sheets API**
2. Create a **Service Account**, download the JSON key, save as `src/services/google.json`
3. Share your spreadsheet with the service account email (`network-viz-server@data-visual-499106.iam.gserviceaccount.com`)
4. Ensure all sheet names match the `*_SHEET` environment variables

## License

MIT
