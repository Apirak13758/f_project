# API Documentation

## Base URL
```
http://localhost:3000/api/v1
```

## Authentication
Currently, the API does not require authentication. For production, you should implement API key or JWT authentication.

## Response Format

All responses follow a standard format:

### Success Response
```json
{
  "success": true,
  "data": {...},
  "timestamp": "2024-01-01T00:00:00Z"
}
```

### Error Response
```json
{
  "success": false,
  "error": "Error message",
  "timestamp": "2024-01-01T00:00:00Z"
}
```

## Endpoints

### Health Check

#### Check Server Status
```
GET /health
```

**Response:**
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T00:00:00Z"
}
```

---

### Network Data

#### Get All Network Data
```
GET /api/v1/network
```

**Description:** Retrieve all nodes, edges, and metrics

**Response:**
```json
{
  "success": true,
  "data": {
    "nodes": [...],
    "edges": [...],
    "metrics": [...],
    "timestamp": "2024-01-01T00:00:00Z",
    "version": "1.0.0"
  }
}
```

---

### Nodes

#### Get All Nodes
```
GET /api/v1/nodes
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "node1",
      "label": "Server 1",
      "nodeType": "server",
      "status": "active",
      "x": 100,
      "y": 200,
      "metadata": {}
    }
  ]
}
```

#### Get Specific Node
```
GET /api/v1/nodes/:id
```

**Parameters:**
- `id` (string) - Node ID

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "node1",
    "label": "Server 1",
    "nodeType": "server",
    "status": "active",
    "x": 100,
    "y": 200,
    "metadata": {}
  }
}
```

#### Create Node
```
POST /api/v1/nodes
```

**Request Body:**
```json
{
  "id": "node2",
  "label": "Server 2",
  "nodeType": "server",
  "status": "active",
  "x": 200,
  "y": 300,
  "metadata": {
    "description": "Secondary server"
  }
}
```

**Required Fields:**
- `id` - Unique identifier
- `label` - Display name
- `nodeType` - Type of node

**Optional Fields:**
- `status` - Status (active, inactive, warning, error)
- `x`, `y` - Coordinates
- `metadata` - Custom metadata

**Response:**
```json
{
  "success": true,
  "message": "Node added successfully"
}
```

#### Update Node
```
PATCH /api/v1/nodes/:id
```

**Parameters:**
- `id` (string) - Node ID

**Request Body:**
```json
{
  "status": "inactive",
  "label": "Updated Server 1"
}
```

**Response:**
```json
{
  "success": true,
  "message": "Node updated successfully"
}
```

---

### Edges

#### Get All Edges
```
GET /api/v1/edges
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "edge1",
      "source": "node1",
      "target": "node2",
      "label": "Connection",
      "weight": 5,
      "edgeType": "tcp",
      "metadata": {}
    }
  ]
}
```

#### Create Edge
```
POST /api/v1/edges
```

**Request Body:**
```json
{
  "id": "edge2",
  "source": "node1",
  "target": "node3",
  "label": "Data Flow",
  "weight": 10,
  "edgeType": "http",
  "metadata": {}
}
```

**Required Fields:**
- `id` - Unique identifier
- `source` - Source node ID
- `target` - Target node ID

**Optional Fields:**
- `label` - Display label
- `weight` - Connection weight
- `edgeType` - Type of connection
- `metadata` - Custom metadata

**Response:**
```json
{
  "success": true,
  "message": "Edge added successfully"
}
```

---

### Metrics

#### Get All Metrics
```
GET /api/v1/metrics
```

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "metric1",
      "timestamp": "2024-01-01T00:00:00Z",
      "nodeId": "node1",
      "metricName": "cpu_usage",
      "value": 45,
      "unit": "%"
    }
  ]
}
```

#### Create Metric
```
POST /api/v1/metrics
```

**Request Body:**
```json
{
  "id": "metric2",
  "timestamp": "2024-01-01T00:00:00Z",
  "nodeId": "node1",
  "metricName": "memory_usage",
  "value": 60,
  "unit": "%"
}
```

**Required Fields:**
- `id` - Unique identifier
- `nodeId` - Associated node ID
- `metricName` - Name of the metric
- `value` - Metric value

**Optional Fields:**
- `timestamp` - Timestamp (defaults to now)
- `unit` - Unit of measurement

**Response:**
```json
{
  "success": true,
  "message": "Metric added successfully"
}
```

---

## WebSocket API

### Connection
```
ws://localhost:3000/ws
```

### Message Format

All messages follow this structure:
```json
{
  "type": "message_type",
  "payload": {...},
  "timestamp": "2024-01-01T00:00:00Z"
}
```

### Message Types

#### Sync (Server → Client)
Sent upon connection with initial data.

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

#### Subscribe (Client → Server)
Subscribe to real-time updates.

```json
{
  "type": "subscribe",
  "payload": {},
  "timestamp": "2024-01-01T00:00:00Z"
}
```

#### Unsubscribe (Client → Server)
Unsubscribe from updates.

```json
{
  "type": "unsubscribe",
  "payload": {},
  "timestamp": "2024-01-01T00:00:00Z"
}
```

#### Update (Server → Client)
Broadcast when data changes (only sent to subscribed clients).

```json
{
  "type": "update",
  "payload": {
    "action": "node_added|node_updated|edge_added|metric_added",
    "data": {...},
    "nodeId": "node1"
  },
  "timestamp": "2024-01-01T00:00:00Z"
}
```

---

## Error Codes

| Code | Message | Description |
|------|---------|-------------|
| 200 | Success | Request successful |
| 400 | Bad Request | Invalid request parameters |
| 404 | Not Found | Resource not found |
| 500 | Server Error | Internal server error |

---

## Rate Limiting

Currently disabled. Can be enabled in `src/config.ts`.

---

## CORS

CORS is enabled for all origins by default. For production, restrict to specific origins in the ElysiaJS configuration.

---

## Examples

### cURL

```bash
# Get all nodes
curl http://localhost:3000/api/v1/nodes

# Add a node
curl -X POST http://localhost:3000/api/v1/nodes \
  -H "Content-Type: application/json" \
  -d '{
    "id": "node1",
    "label": "Server",
    "nodeType": "server",
    "status": "active"
  }'

# Update a node
curl -X PATCH http://localhost:3000/api/v1/nodes/node1 \
  -H "Content-Type: application/json" \
  -d '{"status": "inactive"}'
```

### JavaScript/Fetch

```javascript
// Get nodes
const response = await fetch('http://localhost:3000/api/v1/nodes');
const data = await response.json();

// Add node
await fetch('http://localhost:3000/api/v1/nodes', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    id: 'node1',
    label: 'Server',
    nodeType: 'server'
  })
});
```

### WebSocket

```javascript
const ws = new WebSocket('ws://localhost:3000/ws');

ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  console.log(message);
};

ws.send(JSON.stringify({
  type: 'subscribe',
  payload: {},
  timestamp: new Date().toISOString()
}));
```

---

## Best Practices

1. **Error Handling**: Always check `success` field in responses
2. **Validation**: Validate data on the client before sending
3. **Performance**: Cache network data locally when possible
4. **Real-time**: Use WebSocket for live updates instead of polling
5. **IDs**: Use unique, meaningful IDs for nodes and edges
6. **Metrics**: Use consistent timestamp formats (ISO 8601)

---

## Support

For issues or questions, please check the README.md and QUICKSTART.md files.
