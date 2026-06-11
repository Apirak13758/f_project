import { Elysia } from 'elysia';
import { UserSearchModel } from './model';
import { UserSearchService } from './service';
import { authMacro } from '../../guards/auth.macro';

export const usersModule = new Elysia({ prefix: '/users' })
  .use(UserSearchModel)
  .use(authMacro)
  .get(
    '/search',
    async ({ query }) => {
      const results = await UserSearchService.search(query.q ?? '');
      return { results };
    },
    { query: 'users.SearchQuery', isAuth: true }
  );
