import { Request, Response, NextFunction } from 'express';
import { ZodSchema, ZodError } from 'zod';
import { AppError } from '../utils/errors';

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        const fieldErrors = err.flatten().fieldErrors;
        const summary = Object.entries(fieldErrors)
          .map(([field, msgs]) => `${field}: ${(msgs || []).join(', ')}`)
          .filter(Boolean)
          .join(' | ');
        next(
          new AppError(
            summary ? `Validation failed: ${summary}` : 'Validation failed',
            400,
            'VALIDATION_ERROR',
            fieldErrors
          )
        );
        return;
      }
      next(err);
    }
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const parsed = schema.parse(req.query);
      req.query = parsed as unknown as Request['query'];
      next();
    } catch (err) {
      if (err instanceof ZodError) {
        next(
          new AppError('Invalid query parameters', 400, 'VALIDATION_ERROR', err.flatten().fieldErrors)
        );
        return;
      }
      next(err);
    }
  };
}
