export const DEFAULT_PAGE_SIZE = 20;

/** Mirrors worker/pagination.ts — src must not import from worker/. */
export type Paginated<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};
