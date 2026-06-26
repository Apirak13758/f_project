// Thin wrapper over Authentik's Admin REST API (/api/v3/).
// Auth: Bearer token from AUTHENTIK_TOKEN_SECRET (a service-account API token in Authentik).
// Base host is derived from AUTHENTIK_ISSUER by stripping the "/application/o/<slug>/" suffix.

export abstract class AuthentikAdminService {
  private static baseUrl(): string {
    const issuer = process.env.AUTHENTIK_ISSUER!;
    return issuer.replace(/\/application\/.*$/, '');
  }

  private static token(): string {
    return process.env.AUTHENTIK_TOKEN_SECRET!;
  }

  private static async apiFetch<T = any>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl()}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.token()}`,
        ...(init?.headers ?? {})
      }
    });
    if (!res.ok) {
      throw new Error(`Authentik API error ${res.status}: ${await res.text().catch(() => '')}`);
    }
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  /** Resolves an Authentik internal numeric PK from a username. Needed for MFA lookups. */
  static async getUserPk(username: string): Promise<number | null> {
    const data = await this.apiFetch<{ results: Array<{ pk: number }> }>(
      `/api/v3/core/users/?username=${encodeURIComponent(username)}`
    );
    return data.results[0]?.pk ?? null;
  }

  static async getUserEvents(username: string, page: number, pageSize: number, action?: string) {
    const params = new URLSearchParams({
      username,
      page: String(page),
      page_size: String(pageSize)
    });
    if (action) params.set('action', action);
    const data = await this.apiFetch<{ results: any[]; pagination: any }>(`/api/v3/events/events/?${params}`);
    // Authentik's `action` filter is a substring match, not exact — "login" also
    // matches "login_failed". Re-filter exactly so e.g. the login tab never shows
    // login_failed rows. (Pagination counts stay Authentik's, may be off by the
    // few leaked rows per page — acceptable, since results shown are correct.)
    if (action) data.results = data.results.filter((ev) => ev.action === action);
    return data;
  }

  static async getUserSessions(username: string) {
    const params = new URLSearchParams({ user__username: username });
    return this.apiFetch(`/api/v3/core/authenticated_sessions/?${params}`);
  }

  // /authenticators/all/ is self-scoped to the calling token's own user, and the
  // per-type endpoints ignore the `user` filter param (always return all users'
  // devices) — so we fetch each type and filter by user pk client-side.
  private static readonly MFA_DEVICE_TYPES = ['totp', 'webauthn', 'static', 'sms', 'duo'] as const;

  static async getUserMfa(username: string) {
    const pk = await this.getUserPk(username);
    if (pk === null) return { results: [] };

    const perType = await Promise.all(
      this.MFA_DEVICE_TYPES.map(async (type) => {
        const data = await this.apiFetch<{ results: any[] }>(
          `/api/v3/authenticators/${type}/?page_size=500`
        );
        return (data.results ?? [])
          .filter((d) => d.user?.pk === pk)
          .map((d) => ({ ...d, type }));
      })
    );

    return { results: perType.flat() };
  }

  /** deviceType: totp | webauthn | static | sms | duo */
  static async deleteMfaDevice(deviceType: string, deviceId: string): Promise<void> {
    await this.apiFetch(`/api/v3/authenticators/${deviceType}/${deviceId}/`, { method: 'DELETE' });
  }
}
