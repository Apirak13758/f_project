import { Elysia } from 'elysia';
import { sheetsService } from './services/googleSheets';

const PORT = parseInt(process.env.PORT || '3000');
const HOST = process.env.HOST || '0.0.0.0';

const app = new Elysia();

// Health check
app.get('/health', () => ({
  status: 'ok',
  timestamp: new Date().toISOString(),
}));

// REST API endpoints
app.group('/api/v1', (api) => {

  // Get all devices
  api.get('/devices', async () => {
    try {
      const devices = await sheetsService.getDevices();
      console.log(typeof devices)
      return { success: true, data: devices };
    } catch (error) {
      console.error('Error fetching devices:', error);
      return { success: false, error: 'Failed to fetch devices' };
    }
  });

  // Get specific device
  api.get('/devices/:id', async ({ params }) => {
    try {
      const devices = await sheetsService.getDevices();
      const device = devices.find((d) => d.id === params.id);
      if (!device) {
        return { success: false, error: 'Device not found' };
      }
      return { success: true, data: device };
    } catch (error) {
      console.error('Error fetching device:', error);
      return { success: false, error: 'Failed to fetch device' };
    }
  });

  // Get filtered devices by multiple query parameters.
  // to use /api/v1/devices/filter?vendor=TP-Link&status=Active
  api.get('/devices/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      const filterKeys = Object.keys(filters);

      if (!filterKeys.length) {
        return { success: false, error: 'No filter parameters provided' };
      }

      const devices = await sheetsService.getDevices();
      const filteredDevices = devices.filter((device) =>
        filterKeys.every((key) => {
          const deviceValue = String((device as any)[key] ?? '').toLowerCase();
          const filterValue = String(filters[key]).toLowerCase();
          //console.log(deviceValue, filterValue, deviceValue.includes(filterValue));
          return deviceValue.includes(filterValue);
        })
      );

      return { success: true, data: filteredDevices };
    } catch (error) {
      console.error('Error fetching device:', error);
      return { success: false, error: 'Failed to fetch device' };
    }
  });

  // Add new device
  api.post('/devices', async ({ body }) => {
    try {
      const deviceData = body as any;
      await sheetsService.addDevice(deviceData);

      return { success: true, message: 'Device added successfully' };
    } catch (error) {
      console.error('Error adding device:', error);
      return { success: false, error: 'Failed to add device' };
    }
  });

  // Update device
  api.patch('/devices/:id', async ({ params, body }) => {
    try {
      const updates = body as any;
      await sheetsService.updateDevice(params.id, updates);

      return { success: true, message: 'Device updated successfully' };
    } catch (error) {
      console.error('Error updating device:', error);
      return { success: false, error: 'Failed to update device' };
    }
  });

  return api;
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Network Data Visualization Server running at http://${HOST}:${PORT}`);
  console.log(`📡 WebSocket available at ws://${HOST}:${PORT}/ws`);
  console.log(`📚 API documentation available at http://${HOST}:${PORT}/api/v1`);
});

export default app;
