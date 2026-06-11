# Quick Start Guide

## 1. Install Dependencies

```bash
bun install
# or: npm install
```

## 2. Set Up Google Sheets

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project
3. Enable **Google Sheets API** and **Google Drive API**
4. Create a Service Account:
   - Go to "Service Accounts"
   - Click "Create Service Account"
   - Name it "network-viz-server"
   - Grant it "Editor" role
5. Create a JSON key:
   - Click on the service account
   - Go to "Keys" tab
   - Click "Add Key" > "Create new key"
   - Select "JSON"
   - Save the file

6. Extract values from the JSON key:
   - `client_email` → `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `private_key` → `GOOGLE_PRIVATE_KEY`

7. Create your Google Sheet for network data

8. Share the sheet with the service account email

9. Get the Sheet ID from the URL: `https://docs.google.com/spreadsheets/d/{SHEET_ID}/...`

## 3. Configure Environment

Create `.env` file:

```env
GOOGLE_SHEETS_ID=your-sheet-id
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project-id.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----
PORT=3000
HOST=0.0.0.0
```

**Important:** Replace `\n` in the private key with actual newlines when pasting.

## 4. Set Up Google Sheet Structure

Create these sheets in your Google Sheets document:

### Sheet 1: "Nodes"
| id | label | nodeType | status | x | y | description |
|----|-------|----------|--------|---|---|----|
| node1 | Server 1 | server | active | 100 | 200 | Main server |

### Sheet 2: "Edges"
| id | source | target | label | weight | edgeType | description |
|----|--------|--------|-------|--------|----------|---|
| edge1 | node1 | node2 | Connection | 5 | tcp | Data flow |

### Sheet 3: "Metrics"
| id | timestamp | nodeId | metricName | value | unit |
|----|-----------|--------|-----------|-------|------|
| metric1 | 2024-01-01T00:00:00Z | node1 | cpu_usage | 45 | % |

## 5. Run the Server

**Development mode:**
```bash
bun run dev
# or: npm run dev
```

**Production mode:**
```bash
npm run build
npm start
```

Server will start at: `http://localhost:8080`

## 6. Test the API

### Check Health
```bash
curl http://localhost:8080/health
```

### Get Network Data
```bash
curl http://localhost:8080/api/v1/network
```

### Add a Node
```bash
curl -X POST http://localhost:8080/api/v1/nodes \
  -H "Content-Type: application/json" \
  -d '{
    "id": "node2",
    "label": "Client 1",
    "nodeType": "client",
    "status": "active",
    "x": 300,
    "y": 200
  }'
```

## 7. Connect WebSocket Client

Open browser console and run:

```javascript
const ws = new WebSocket('ws://localhost:8080/ws');

ws.onopen = () => {
  console.log('Connected!');
  ws.send(JSON.stringify({
    type: 'subscribe',
    payload: {},
    timestamp: new Date().toISOString()
  }));
};

ws.onmessage = (event) => {
  console.log('Message:', JSON.parse(event.data));
};
```

## Troubleshooting

### Port Already in Use
```bash
# Change PORT in .env
PORT=3001
```

### Permission Denied
- Verify service account has sheet access
- Check environment variables

### WebSocket Not Connecting
- Verify server is running
- Check firewall/proxy settings
- Try accessing http://localhost:8080/health first

## Next Steps

1. **Frontend Integration**: Connect your visualization frontend to the WebSocket
2. **Custom Metrics**: Add more metrics to your Metrics sheet
3. **Authentication**: Add API key authentication for production
4. **Database Migration**: Consider upgrading to a full database (PostgreSQL, MongoDB)
5. **Deployment**: Deploy to cloud (Heroku, AWS, Google Cloud, Vercel)

## Resources

- [ElysiaJS Documentation](https://elysiajs.com/)
- [Google Sheets API](https://developers.google.com/sheets/api)
- [WebSocket API](https://developer.mozilla.org/en-US/docs/Web/API/WebSocket)
