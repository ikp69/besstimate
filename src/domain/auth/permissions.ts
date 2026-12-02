import { AuthenticatedUser, isAdministrator } from "./roles";

export class AuthorizationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 403) {
    super(message);
    this.name = "AuthorizationError";
    this.statusCode = statusCode;
  }
}

export function assertAuthenticated(user: AuthenticatedUser | null | undefined): asserts user is AuthenticatedUser {
  if (!user) {
    throw new AuthorizationError("Authentication required.", 401);
  }
}

export function assertAdmin(user: AuthenticatedUser | null | undefined): asserts user is AuthenticatedUser {
  assertAuthenticated(user);
  if (!isAdministrator(user.role)) {
    throw new AuthorizationError("Forbidden: Administrator access required.", 403);
  }
}

export function assertEngineerOrAdmin(user: AuthenticatedUser | null | undefined): asserts user is AuthenticatedUser {
  assertAuthenticated(user);
  if (user.role !== "ENGINEER" && !isAdministrator(user.role)) {
    throw new AuthorizationError("Forbidden: Engineer access required.", 403);
  }
}
