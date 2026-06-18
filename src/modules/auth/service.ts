import { authenticateUser } from '../../services/auth';
import type { AuthUserPayload } from './model';

/**
 * Auth service — delegates to the existing LDAP authentication service.
 * Abstract class with static methods: no HTTP coupling, easy to test.
 */
export abstract class AuthService {
  static async login(
    username: string,
    password: string,
    ipAddress: string
  ): Promise<AuthUserPayload> {
    return authenticateUser(username, password, ipAddress) as Promise<AuthUserPayload>;
  }
}
