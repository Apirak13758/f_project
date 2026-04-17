import { Elysia } from 'elysia';
import { UserSearchModel } from './model';
import { UserSearchService } from './service';

export const usersModule = new Elysia({ prefix: '/users' })
  .use(UserSearchModel)
  .get(
    '/search',
    async ({ query }) => {
      const results = await UserSearchService.search(query.q ?? '');
      return { results };
    },
    { query: 'users.SearchQuery' }
  );
