import { Elysia } from 'elysia';
import { sheetsService } from './services/googleSheets';
import {
  servicesService,
  vlanService,
  professorService,
  wiredMgmtService,
  allMgmtServerService,
  newPublicService,
  unifiService,
} from './services/sheets';

const PORT = parseInt(process.env.PORT || '3000');
const HOST = process.env.HOST || '0.0.0.0';

const app = new Elysia();

// Health check
app.get('/health', () => ({
  status: 'ok',
  timestamp: new Date().toISOString(),
}));

// Generic CRUD factory for any sheet service
function createSheetRoutes<T extends { id?: string }>(
  prefix: string,
  service: {
    getAll(): Promise<T[]>;
    getById(id: string): Promise<T | undefined>;
    add(record: T): Promise<void>;
    update(id: string, updates: Partial<T>): Promise<void>;
    filter(filters: Record<string, string>): Promise<T[]>;
  },
) {
  return (api: any) => {
    api.get(prefix, async () => {
      try {
        const data = await service.getAll();
        return { success: true, data };
      } catch (error) {
        console.error(`Error fetching ${prefix}:`, error);
        return { success: false, error: `Failed to fetch ${prefix}` };
      }
    });

    api.get(`${prefix}/filter`, async ({ query }) => {
      try {
        const filters = query as Record<string, string>;
        if (!Object.keys(filters).length) {
          return { success: false, error: 'No filter parameters provided' };
        }
        const data = await service.filter(filters);
        return { success: true, data };
      } catch (error) {
        console.error(`Error filtering ${prefix}:`, error);
        return { success: false, error: `Failed to filter ${prefix}` };
      }
    });

    api.get(`${prefix}/:id`, async ({ params }) => {
      try {
        const data = await service.getById(params.id);
        if (!data) {
          return { success: false, error: `${prefix} not found` };
        }
        return { success: true, data };
      } catch (error) {
        console.error(`Error fetching ${prefix}:`, error);
        return { success: false, error: `Failed to fetch ${prefix}` };
      }
    });

    api.post(prefix, async ({ body }) => {
      try {
        await service.add(body as T);
        return { success: true, message: `${prefix} added successfully` };
      } catch (error) {
        console.error(`Error adding ${prefix}:`, error);
        return { success: false, error: `Failed to add ${prefix}` };
      }
    });

    api.patch(`${prefix}/:id`, async ({ params, body }) => {
      try {
        await service.update(params.id, body as Partial<T>);
        return { success: true, message: `${prefix} updated successfully` };
      } catch (error) {
        console.error(`Error updating ${prefix}:`, error);
        return { success: false, error: `Failed to update ${prefix}` };
      }
    });

    return api;
  };
}

// REST API endpoints
app.group('/api/v1', (api) => {
  // --- Device Sheet (existing) ---
  api.get('/devices', async () => {
    try {
      const devices = await sheetsService.getDevices();
      return { success: true, data: devices };
    } catch (error) {
      console.error('Error fetching devices:', error);
      return { success: false, error: 'Failed to fetch devices' };
    }
  });

  api.get('/devices/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      if (!Object.keys(filters).length) {
        return { success: false, error: 'No filter parameters provided' };
      }
      const devices = await sheetsService.getDevices();
      const filteredDevices = devices.filter((device) =>
        Object.keys(filters).every((key) => {
          const deviceValue = String((device as any)[key] ?? '').toLowerCase();
          const filterValue = String(filters[key]).toLowerCase();
          return deviceValue.includes(filterValue);
        })
      );
      return { success: true, data: filteredDevices };
    } catch (error) {
      console.error('Error fetching devices:', error);
      return { success: false, error: 'Failed to fetch devices' };
    }
  });

  api.get('/devices/:id', async ({ params }) => {
    try {
      const devices = await sheetsService.getDevices();
      const device = devices.find((d) => d.id === params.id);
      if (!device) return { success: false, error: 'Device not found' };
      return { success: true, data: device };
    } catch (error) {
      console.error('Error fetching device:', error);
      return { success: false, error: 'Failed to fetch device' };
    }
  });

  api.post('/devices', async ({ body }) => {
    try {
      await sheetsService.addDevice(body as any);
      return { success: true, message: 'Device added successfully' };
    } catch (error) {
      console.error('Error adding device:', error);
      return { success: false, error: 'Failed to add device' };
    }
  });

  api.patch('/devices/:id', async ({ params, body }) => {
    try {
      await sheetsService.updateDevice(params.id, body as any);
      return { success: true, message: 'Device updated successfully' };
    } catch (error) {
      console.error('Error updating device:', error);
      return { success: false, error: 'Failed to update device' };
    }
  });

  // --- Services Sheet ---
  api.get('/services', async () => {
    try {
      const data = await servicesService.getAll();
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching services:', error);
      return { success: false, error: 'Failed to fetch services' };
    }
  });

  api.get('/services/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      if (!Object.keys(filters).length) {
        return { success: false, error: 'No filter parameters provided' };
      }
      const data = await servicesService.filter(filters);
      return { success: true, data };
    } catch (error) {
      console.error('Error filtering services:', error);
      return { success: false, error: 'Failed to filter services' };
    }
  });

  api.get('/services/:id', async ({ params }) => {
    try {
      const data = await servicesService.getById(params.id);
      if (!data) return { success: false, error: 'Service not found' };
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching service:', error);
      return { success: false, error: 'Failed to fetch service' };
    }
  });

  api.post('/services', async ({ body }) => {
    try {
      await servicesService.add(body as any);
      return { success: true, message: 'Service added successfully' };
    } catch (error) {
      console.error('Error adding service:', error);
      return { success: false, error: 'Failed to add service' };
    }
  });

  api.patch('/services/:id', async ({ params, body }) => {
    try {
      await servicesService.update(params.id, body as any);
      return { success: true, message: 'Service updated successfully' };
    } catch (error) {
      console.error('Error updating service:', error);
      return { success: false, error: 'Failed to update service' };
    }
  });

  // --- VLAN Sheet ---
  api.get('/vlans', async () => {
    try {
      const data = await vlanService.getAll();
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching vlans:', error);
      return { success: false, error: 'Failed to fetch vlans' };
    }
  });

  api.get('/vlans/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      if (!Object.keys(filters).length) {
        return { success: false, error: 'No filter parameters provided' };
      }
      const data = await vlanService.filter(filters);
      return { success: true, data };
    } catch (error) {
      console.error('Error filtering vlans:', error);
      return { success: false, error: 'Failed to filter vlans' };
    }
  });

  api.get('/vlans/:id', async ({ params }) => {
    try {
      const data = await vlanService.getById(params.id);
      if (!data) return { success: false, error: 'VLAN not found' };
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching VLAN:', error);
      return { success: false, error: 'Failed to fetch VLAN' };
    }
  });

  api.post('/vlans', async ({ body }) => {
    try {
      await vlanService.add(body as any);
      return { success: true, message: 'VLAN added successfully' };
    } catch (error) {
      console.error('Error adding VLAN:', error);
      return { success: false, error: 'Failed to add VLAN' };
    }
  });

  api.patch('/vlans/:id', async ({ params, body }) => {
    try {
      await vlanService.update(params.id, body as any);
      return { success: true, message: 'VLAN updated successfully' };
    } catch (error) {
      console.error('Error updating VLAN:', error);
      return { success: false, error: 'Failed to update VLAN' };
    }
  });

  // --- Professor Sheet ---
  api.get('/professors', async () => {
    try {
      const data = await professorService.getAll();
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching professors:', error);
      return { success: false, error: 'Failed to fetch professors' };
    }
  });

  api.get('/professors/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      if (!Object.keys(filters).length) {
        return { success: false, error: 'No filter parameters provided' };
      }
      const data = await professorService.filter(filters);
      return { success: true, data };
    } catch (error) {
      console.error('Error filtering professors:', error);
      return { success: false, error: 'Failed to filter professors' };
    }
  });

  api.get('/professors/:id', async ({ params }) => {
    try {
      const data = await professorService.getById(params.id);
      if (!data) return { success: false, error: 'Professor not found' };
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching professor:', error);
      return { success: false, error: 'Failed to fetch professor' };
    }
  });

  api.post('/professors', async ({ body }) => {
    try {
      await professorService.add(body as any);
      return { success: true, message: 'Professor added successfully' };
    } catch (error) {
      console.error('Error adding professor:', error);
      return { success: false, error: 'Failed to add professor' };
    }
  });

  api.patch('/professors/:id', async ({ params, body }) => {
    try {
      await professorService.update(params.id, body as any);
      return { success: true, message: 'Professor updated successfully' };
    } catch (error) {
      console.error('Error updating professor:', error);
      return { success: false, error: 'Failed to update professor' };
    }
  });

  // --- WiredMGMT Network Sheet ---
  api.get('/wired-mgmt', async () => {
    try {
      const data = await wiredMgmtService.getAll();
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching wired-mgmt:', error);
      return { success: false, error: 'Failed to fetch wired-mgmt' };
    }
  });

  api.get('/wired-mgmt/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      if (!Object.keys(filters).length) {
        return { success: false, error: 'No filter parameters provided' };
      }
      const data = await wiredMgmtService.filter(filters);
      return { success: true, data };
    } catch (error) {
      console.error('Error filtering wired-mgmt:', error);
      return { success: false, error: 'Failed to filter wired-mgmt' };
    }
  });

  api.get('/wired-mgmt/:id', async ({ params }) => {
    try {
      const data = await wiredMgmtService.getById(params.id);
      if (!data) return { success: false, error: 'WiredMGMT record not found' };
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching wired-mgmt:', error);
      return { success: false, error: 'Failed to fetch wired-mgmt' };
    }
  });

  api.post('/wired-mgmt', async ({ body }) => {
    try {
      await wiredMgmtService.add(body as any);
      return { success: true, message: 'WiredMGMT record added successfully' };
    } catch (error) {
      console.error('Error adding wired-mgmt:', error);
      return { success: false, error: 'Failed to add wired-mgmt' };
    }
  });

  api.patch('/wired-mgmt/:id', async ({ params, body }) => {
    try {
      await wiredMgmtService.update(params.id, body as any);
      return { success: true, message: 'WiredMGMT record updated successfully' };
    } catch (error) {
      console.error('Error updating wired-mgmt:', error);
      return { success: false, error: 'Failed to update wired-mgmt' };
    }
  });

  // --- AllMGMT Server Sheet ---
  api.get('/all-mgmt', async () => {
    try {
      const data = await allMgmtServerService.getAll();
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching all-mgmt:', error);
      return { success: false, error: 'Failed to fetch all-mgmt' };
    }
  });

  api.get('/all-mgmt/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      if (!Object.keys(filters).length) {
        return { success: false, error: 'No filter parameters provided' };
      }
      const data = await allMgmtServerService.filter(filters);
      return { success: true, data };
    } catch (error) {
      console.error('Error filtering all-mgmt:', error);
      return { success: false, error: 'Failed to filter all-mgmt' };
    }
  });

  api.get('/all-mgmt/:id', async ({ params }) => {
    try {
      const data = await allMgmtServerService.getById(params.id);
      if (!data) return { success: false, error: 'AllMGMT record not found' };
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching all-mgmt:', error);
      return { success: false, error: 'Failed to fetch all-mgmt' };
    }
  });

  api.post('/all-mgmt', async ({ body }) => {
    try {
      await allMgmtServerService.add(body as any);
      return { success: true, message: 'AllMGMT record added successfully' };
    } catch (error) {
      console.error('Error adding all-mgmt:', error);
      return { success: false, error: 'Failed to add all-mgmt' };
    }
  });

  api.patch('/all-mgmt/:id', async ({ params, body }) => {
    try {
      await allMgmtServerService.update(params.id, body as any);
      return { success: true, message: 'AllMGMT record updated successfully' };
    } catch (error) {
      console.error('Error updating all-mgmt:', error);
      return { success: false, error: 'Failed to update all-mgmt' };
    }
  });

  // --- NEWPublic 72 Sheet ---
  api.get('/new-public', async () => {
    try {
      const data = await newPublicService.getAll();
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching new-public:', error);
      return { success: false, error: 'Failed to fetch new-public' };
    }
  });

  api.get('/new-public/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      if (!Object.keys(filters).length) {
        return { success: false, error: 'No filter parameters provided' };
      }
      const data = await newPublicService.filter(filters);
      return { success: true, data };
    } catch (error) {
      console.error('Error filtering new-public:', error);
      return { success: false, error: 'Failed to filter new-public' };
    }
  });

  api.get('/new-public/:id', async ({ params }) => {
    try {
      const data = await newPublicService.getById(params.id);
      if (!data) return { success: false, error: 'NEWPublic record not found' };
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching new-public:', error);
      return { success: false, error: 'Failed to fetch new-public' };
    }
  });

  api.post('/new-public', async ({ body }) => {
    try {
      await newPublicService.add(body as any);
      return { success: true, message: 'NEWPublic record added successfully' };
    } catch (error) {
      console.error('Error adding new-public:', error);
      return { success: false, error: 'Failed to add new-public' };
    }
  });

  api.patch('/new-public/:id', async ({ params, body }) => {
    try {
      await newPublicService.update(params.id, body as any);
      return { success: true, message: 'NEWPublic record updated successfully' };
    } catch (error) {
      console.error('Error updating new-public:', error);
      return { success: false, error: 'Failed to update new-public' };
    }
  });

  // --- UniFi Network Sheet ---
  api.get('/unifi', async () => {
    try {
      const data = await unifiService.getAll();
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching unifi:', error);
      return { success: false, error: 'Failed to fetch unifi' };
    }
  });

  api.get('/unifi/filter', async ({ query }) => {
    try {
      const filters = query as Record<string, string>;
      if (!Object.keys(filters).length) {
        return { success: false, error: 'No filter parameters provided' };
      }
      const data = await unifiService.filter(filters);
      return { success: true, data };
    } catch (error) {
      console.error('Error filtering unifi:', error);
      return { success: false, error: 'Failed to filter unifi' };
    }
  });

  api.get('/unifi/:id', async ({ params }) => {
    try {
      const data = await unifiService.getById(params.id);
      if (!data) return { success: false, error: 'UniFi record not found' };
      return { success: true, data };
    } catch (error) {
      console.error('Error fetching unifi:', error);
      return { success: false, error: 'Failed to fetch unifi' };
    }
  });

  api.post('/unifi', async ({ body }) => {
    try {
      await unifiService.add(body as any);
      return { success: true, message: 'UniFi record added successfully' };
    } catch (error) {
      console.error('Error adding unifi:', error);
      return { success: false, error: 'Failed to add unifi' };
    }
  });

  api.patch('/unifi/:id', async ({ params, body }) => {
    try {
      await unifiService.update(params.id, body as any);
      return { success: true, message: 'UniFi record updated successfully' };
    } catch (error) {
      console.error('Error updating unifi:', error);
      return { success: false, error: 'Failed to update unifi' };
    }
  });

  // --- Summary endpoint ---
  api.get('/summary', async () => {
    try {
      const [devices, services, vlans, professors] = await Promise.all([
        sheetsService.getDevices(),
        servicesService.getAll(),
        vlanService.getAll(),
        professorService.getAll(),
      ]);

      return {
        success: true,
        data: {
          devices: devices.length,
          services: services.length,
          vlans: vlans.length,
          professors: professors.length,
        },
      };
    } catch (error) {
      console.error('Error fetching summary:', error);
      return { success: false, error: 'Failed to fetch summary' };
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
