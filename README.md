# Network Data Visualization Server

A TypeScript-based WebSocket server built with [ElysiaJS](https://elysiajs.com/) for real-time network data visualization, with Google Sheets integration for data storage.

## Features

- ✅ Google Sheets integration for data persistence
- ✅ RESTful API for CRUD operations
- ✅ TypeScript support

## Prerequisites

- Node.js 18+ or [Bun](https://bun.sh/)
- Google Cloud Project with Sheets API enabled
- Service Account credentials for Google Sheets access

## Setup

### 1. Install Dependencies

```bash
# Using Bun
bun install

# Using npm
npm install

# Using yarn
yarn install
```

### 2. Configure Google Sheets

1. Create a Google Cloud Project
2. Enable the Google Sheets API
3. Create a Service Account and download the JSON key
4. Share your Google Sheet with the service account email
5. Copy the sheet ID from the URL

### 3. Environment Configuration

Create a `.env` file in the root directory:

```env
# Google Sheets Configuration
GOOGLE_SHEETS_ID=your-sheet-id-here
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project-id.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\nYour\nKey\nHere\n-----END PRIVATE KEY-----

# Server Configuration
PORT=3000
HOST=0.0.0.0

# Sheet Names
DEVICES_SHEET=Device
```

### 4. Google Sheets Setup

Create three sheets in your Google Sheets document with the following headers:

**Device Sheet:**
- id, rack, vendor, deviceType, deviceName, rackName, description, deviceDetail, status, vlan,typeOfIP, accessIP, accessType, assetNumber, serialNumber, credentialHint, notes

## Running

### Development

```bash
# Using Bun
bun run dev

# Using npm
npm run dev
```

### Production

```bash
# Build
npm run build

# Start
npm start
```

## API Documentation

### REST Endpoints

#### Health Check
```
GET /health
```

#### APIdia
```
GET /api/v1/devices
```
GET /api/v1/devices/:id
```
GET /api/v1/devices/filter
```
POST /api/v1/devices
```
PATCH /api/v1/devices/:id
```
### WIP ###
------------------------
### WebSocket API

Connect to: `ws://localhost:3000/ws`

#### Message Types

**Sync (Initial Data)**
```json
{
  "type": "sync",
  "payload": {
    "nodes": [...],
    "edges": [...],
    "metrics": [...],
    "timestamp": "2024-01-01T00:00:00Z",
    "version": "1.0.0"
  },
  "timestamp": "2024-01-01T00:00:00Z"
}
```

**Subscribe**
```json
{
  "type": "subscribe",
  "payload": {},
  "timestamp": "2024-01-01T00:00:00Z"
}
```

**Update (Broadcasted to all clients)**
```json
{
  "type": "update",
  "payload": {
    "action": "node_added",
    "data": {...}
  },
  "timestamp": "2024-01-01T00:00:00Z"
}
```

## Example Client Usage

### Using WebSocket

```typescript
const ws = new WebSocket('ws://localhost:3000/ws');

ws.onopen = () => {
  console.log('Connected');
  ws.send(JSON.stringify({
    type: 'subscribe',
    payload: {},
    timestamp: new Date().toISOString()
  }));
};

ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  console.log('Received:', message);
};

ws.onerror = (error) => {
  console.error('WebSocket error:', error);
};

ws.onclose = () => {
  console.log('Disconnected');
};
```

## License

MIT

## Contributing

Feel free to submit issues and enhancement requests!
