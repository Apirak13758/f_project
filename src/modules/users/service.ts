import { searchADUsers } from '../../services/auth';

/**
 * User search service — delegates to LDAP AD search.
 * Abstract class with static methods: no HTTP coupling, easy to test.
 */
export abstract class UserSearchService {
  static async search(query: string): Promise<Array<{ username: string; name: string }>> {
    if (!query || query.length < 2) return [];
    return searchADUsers(query);
  }
}
