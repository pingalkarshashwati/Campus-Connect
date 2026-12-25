export class AppError extends Error {
  public readonly statusCode: number;
  public readonly details?: Array<{ field: string; message: string }>;

  constructor(
    statusCode: number,
    message: string,
    details?: Array<{ field: string; message: string }>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export const badRequest = (message: string, details?: Array<{ field: string; message: string }>) =>
  new AppError(400, message, details);
export const unauthorized = (message = 'Authentication required.') => new AppError(401, message);
export const forbidden = (message = 'You do not have permission to perform this action.') =>
  new AppError(403, message);
export const notFound = (message = 'Resource not found.') => new AppError(404, message);
export const conflict = (message: string) => new AppError(409, message);
