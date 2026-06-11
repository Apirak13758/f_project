# Network Data Visualization WebSocket Server

A TypeScript-based WebSocket server built with [ElysiaJS](https://elysiajs.com/) for real-time network data visualization, with Google Sheets integration for data storage.

## Features

- ✅ Real-time WebSocket communication
- ✅ Google Sheets integration for data persistence
- ✅ RESTful API for CRUD operations
- ✅ Automatic broadcasting to all connected clients
- ✅ TypeScript support
- ✅ Network data: nodes, edges, metrics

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
NODES_SHEET=Nodes
EDGES_SHEET=Edges
METRICS_SHEET=Metrics
```

### 4. Google Sheets Setup

Create three sheets in your Google Sheets document with the following headers:

**Nodes Sheet:**
- id, label, nodeType, status, x, y, description

**Edges Sheet:**
- id, source, target, label, weight, edgeType, description

**Metrics Sheet:**
- id, timestamp, nodeId, metricName, value, unit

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

#### Network Data
```
GET /api/v1/network
GET /api/v1/nodes
GET /api/v1/edges
GET /api/v1/metrics
```

#### Get Specific Node
```
GET /api/v1/nodes/:id
```

#### Create Data
```
POST /api/v1/nodes
POST /api/v1/edges
POST /api/v1/metrics
```

#### Update Data
```
PATCH /api/v1/nodes/:id
```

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

### Using REST API

```bash
# Get all nodes
curl http://localhost:3000/api/v1/nodes

# Add a new node
curl -X POST http://localhost:3000/api/v1/nodes \
  -H "Content-Type: application/json" \
  -d '{
    "id": "node1",
    "label": "Server 1",
    "nodeType": "server",
    "status": "active",
    "x": 100,
    "y": 200
  }'

# Add an edge
curl -X POST http://localhost:3000/api/v1/edges \
  -H "Content-Type: application/json" \
  -d '{
    "id": "edge1",
    "source": "node1",
    "target": "node2",
    "weight": 5,
    "edgeType": "connection"
  }'

# Update a node
curl -X PATCH http://localhost:3000/api/v1/nodes/node1 \
  -H "Content-Type: application/json" \
  -d '{
    "status": "inactive"
  }'
```

## Project Structure

```
src/
├── index.ts              # Main server entry point
├── types.ts              # TypeScript type definitions
└── services/
    └── googleSheets.ts   # Google Sheets integration
```

## Data Types

### NetworkNode
- `id`: Unique identifier
- `label`: Display label
- `nodeType`: Type of node (e.g., server, client)
- `status`: Current status (active, inactive, warning, error)
- `x`, `y`: Position coordinates
- `metadata`: Additional custom data

### NetworkEdge
- `id`: Unique identifier
- `source`: Source node ID
- `target`: Target node ID
- `label`: Display label
- `weight`: Connection weight/strength
- `edgeType`: Type of connection
- `metadata`: Additional custom data

### NetworkMetric
- `id`: Unique identifier
- `timestamp`: When the metric was recorded
- `nodeId`: Associated node ID
- `metricName`: Name of the metric
- `value`: Metric value
- `unit`: Unit of measurement

## Troubleshooting

### Google Sheets Connection Issues
- Verify service account has access to the sheet
- Check environment variables are correctly set
- Ensure Sheets API is enabled in Google Cloud
- Check that sheet names match your configuration

### WebSocket Connection Issues
- Verify server is running
- Check firewall settings
- Ensure correct hostname and port
- Check browser console for errors

## License

MIT

## Contributing

Feel free to submit issues and enhancement requests!
