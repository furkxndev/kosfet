/**
 * Shape of the authenticated principal attached to `request.user`
 * by the JWT strategy. Kept intentionally minimal — anything else
 * must be loaded from the database by the service that needs it.
 */
export interface AuthUser {
  id: string;
  email: string;
  username: string;
}
