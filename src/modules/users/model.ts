import { Elysia, t } from 'elysia';

export const SearchQuery = t.Object({
  q: t.Optional(t.String())
});
export type SearchQuery = typeof SearchQuery.static;

export const UserSearchModel = new Elysia({ name: 'users.model' })
  .model({ 'users.SearchQuery': SearchQuery });
