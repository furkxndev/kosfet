/** Uniform error envelope produced by the backend AllExceptionsFilter. */
export interface ApiError {
  statusCode: number;
  message: string | string[];
  error: string;
  path?: string;
  timestamp?: string;
  requestId?: string;
}

/** Standard paginated envelope (`common/dto/pagination.dto.ts`). */
export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNext: boolean;
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
}

/** `{ success: boolean }` responses. */
export interface SuccessResponse {
  success: boolean;
}
