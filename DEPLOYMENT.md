# Deployment Guide

This guide covers deploying the Network Data Visualization WebSocket Server to various platforms.

## Prerequisites

- Built and tested locally
- Environment variables configured
- Google Sheets API credentials ready

## Local Deployment

### Run with npm

```bash
npm install
npm run build
npm start
```

### Run with Bun

```bash
bun install
bun run src/index.ts
```

### Run with PM2 (Production Node.js)

```bash
# Install PM2
npm install -g pm2

# Build the project
npm run build

# Start with PM2
pm2 start dist/index.js --name "network-viz"

# View logs
pm2 logs network-viz

# Auto-start on reboot
pm2 startup
pm2 save
```

---

## Docker Deployment

### Create Dockerfile

```dockerfile
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY src ./src
COPY tsconfig.json ./

# Build
RUN npm run build

# Expose port
EXPOSE 3000

# Set environment variables
ENV NODE_ENV=production
ENV HOST=0.0.0.0

# Start server
CMD ["npm", "start"]
```

### Create .dockerignore

```
node_modules
dist
.env
.env.local
.git
.gitignore
README.md
QUICKSTART.md
API.md
DEPLOYMENT.md
npm-debug.log
.DS_Store
```

### Build and Run Docker Image

```bash
# Build image
docker build -t network-viz:latest .

# Run container
docker run -d \
  --name network-viz \
  -p 3000:3000 \
  -e GOOGLE_SHEETS_ID=your-id \
  -e GOOGLE_SERVICE_ACCOUNT_EMAIL=your-email \
  -e GOOGLE_PRIVATE_KEY="your-key" \
  network-viz:latest

# View logs
docker logs -f network-viz
```

### Docker Compose

```yaml
version: '3.8'

services:
  network-viz:
    build: .
    container_name: network-viz-server
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
      - GOOGLE_SHEETS_ID=${GOOGLE_SHEETS_ID}
      - GOOGLE_SERVICE_ACCOUNT_EMAIL=${GOOGLE_SERVICE_ACCOUNT_EMAIL}
      - GOOGLE_PRIVATE_KEY=${GOOGLE_PRIVATE_KEY}
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
```

Run with:
```bash
docker-compose up -d
```

---

## Heroku Deployment

### Prerequisites
- Heroku CLI installed
- Heroku account

### Setup

```bash
# Login to Heroku
heroku login

# Create app
heroku create your-app-name

# Set environment variables
heroku config:set GOOGLE_SHEETS_ID=your-id
heroku config:set GOOGLE_SERVICE_ACCOUNT_EMAIL=your-email
heroku config:set GOOGLE_PRIVATE_KEY='your-key'
heroku config:set PORT=3000

# Deploy
git push heroku main

# View logs
heroku logs --tail
```

### Procfile

Create `Procfile` in root:
```
web: npm start
```

---

## AWS Deployment

### Option 1: EC2

```bash
# SSH into instance
ssh -i your-key.pem ubuntu@your-instance-ip

# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Clone repository
git clone your-repo-url
cd your-repo

# Install dependencies
npm install

# Build
npm run build

# Install PM2
sudo npm install -g pm2

# Start application
pm2 start dist/index.js --name "network-viz"
pm2 startup
pm2 save

# Configure reverse proxy (Nginx)
sudo apt install -y nginx
# Edit /etc/nginx/sites-available/default to proxy to localhost:3000
```

### Option 2: AWS Lambda + API Gateway

**Note:** WebSockets on Lambda require specialized setup with API Gateway.

### Option 3: ECS (Elastic Container Service)

1. Create Docker image (see Docker section)
2. Push to ECR:
```bash
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin your-account.dkr.ecr.us-east-1.amazonaws.com
docker tag network-viz:latest your-account.dkr.ecr.us-east-1.amazonaws.com/network-viz:latest
docker push your-account.dkr.ecr.us-east-1.amazonaws.com/network-viz:latest
```

3. Create ECS task definition and service

---

## Google Cloud Platform (GCP) Deployment

### Cloud Run

```bash
# Configure gcloud
gcloud init

# Deploy to Cloud Run
gcloud run deploy network-viz \
  --source . \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars GOOGLE_SHEETS_ID=your-id,GOOGLE_SERVICE_ACCOUNT_EMAIL=your-email

# View logs
gcloud run logs read network-viz --limit 50
```

### Compute Engine

Similar to AWS EC2, use standard Node.js deployment.

---

## DigitalOcean Deployment

### App Platform

1. Push code to GitHub
2. Connect GitHub to DigitalOcean App Platform
3. Create new app from repository
4. Add environment variables:
   - `GOOGLE_SHEETS_ID`
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - `GOOGLE_PRIVATE_KEY`
5. Deploy

### Droplet

```bash
# SSH into droplet
ssh root@your-droplet-ip

# Follow EC2 instructions for Node.js setup
```

---

## Render Deployment

1. Push code to GitHub
2. Create new Web Service on Render
3. Connect GitHub repository
4. Set environment variables
5. Set start command: `npm start`
6. Build command: `npm run build`
7. Deploy

---

## Azure Deployment

### App Service

1. Create App Service in Azure Portal
2. Deploy from GitHub using GitHub Actions or direct deployment
3. Set environment variables in Application Settings
4. Restart application

---

## Vercel/Railway (Recommended for Edge Functions)

**Note:** Full WebSocket support may be limited on edge platforms.

---

## Nginx Reverse Proxy Setup

For any deployment, use Nginx as reverse proxy:

```nginx
upstream network_viz {
    server localhost:3000;
}

server {
    listen 80;
    server_name your-domain.com;

    location / {
        proxy_pass http://network_viz;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

## SSL/TLS Certificate (Let's Encrypt)

```bash
# Install Certbot
sudo apt install -y certbot python3-certbot-nginx

# Obtain certificate
sudo certbot certonly --nginx -d your-domain.com

# Auto-renewal
sudo certbot renew --dry-run
```

---

## Monitoring

### Health Checks

All platforms should monitor:
```
GET http://your-domain:3000/health
```

### Logs

Configure log aggregation:
- **Papertrail**: Send logs to cloud
- **ELK Stack**: Self-hosted log management
- **Datadog**: Application monitoring
- **New Relic**: Performance monitoring

### Metrics

Monitor:
- CPU usage
- Memory usage
- Active WebSocket connections
- Google Sheets API calls
- Error rates

---

## Performance Optimization

1. **Caching**: Enable caching in config
2. **Database Indexing**: Index Google Sheets (when migrating to proper DB)
3. **Connection Pooling**: Implement connection pooling
4. **Load Balancing**: Use load balancer with multiple instances
5. **CDN**: Cache static content on CDN

---

## Security Checklist

- [ ] Use HTTPS/TLS in production
- [ ] Hide environment variables
- [ ] Implement API authentication
- [ ] Rate limiting enabled
- [ ] CORS properly configured
- [ ] Input validation on all endpoints
- [ ] Regular security updates
- [ ] Database backups
- [ ] DDoS protection enabled
- [ ] WebSocket message validation

---

## Troubleshooting

### Port Already in Use
```bash
# Find process using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>
```

### WebSocket Connection Failed
- Check firewall rules
- Verify reverse proxy WebSocket support
- Check browser console for errors

### Google Sheets API Errors
- Verify credentials are correct
- Check service account has sheet access
- Verify Sheets API is enabled

### Memory Leaks
- Monitor memory usage
- Check for unended connections
- Review event listeners

---

## Rollback Strategy

1. Keep previous version running
2. Use DNS/load balancer to switch
3. Have database backups
4. Document changes for each deployment

---

## Continuous Deployment

### GitHub Actions

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '20'
      - run: npm install
      - run: npm run build
      - name: Deploy to production
        run: |
          # Add your deployment command
          echo "Deploying to production"
```

---

## Support

For specific deployment issues, consult:
- Platform documentation
- ElysiaJS docs: https://elysiajs.com
- Node.js docs: https://nodejs.org/docs
