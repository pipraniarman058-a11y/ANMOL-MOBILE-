import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import { AppError } from '../utils/errors';
import { Admin, IAdmin } from '../models/Admin';
import { Retailer, IRetailer } from '../models/Retailer';

export interface AuthenticatedRequest extends Request {
  auth?: {
    id: string;
    role: 'ADMIN' | 'RETAILER';
    adminRole?: 'SUPER_ADMIN' | 'ADMIN';
  };
  admin?: IAdmin;
  retailer?: IRetailer;
}

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    const payload = verifyAccessToken(token);

    req.auth = {
      id: payload.sub,
      role: payload.role,
      adminRole: payload.adminRole,
    };

    if (payload.role === 'ADMIN') {
      const admin = await Admin.findById(payload.sub);
      if (!admin || !admin.isActive) {
        throw new AppError('Admin account inactive or not found', 401, 'UNAUTHORIZED');
      }
      req.admin = admin;
    } else if (payload.role === 'RETAILER') {
      const retailer = await Retailer.findById(payload.sub);
      if (!retailer) {
        throw new AppError('Retailer account not found', 401, 'UNAUTHORIZED');
      }
      req.retailer = retailer;
    } else {
      throw new AppError('Invalid user role', 403, 'FORBIDDEN');
    }

    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError('Invalid or expired access token', 401, 'TOKEN_INVALID'));
  }
}

export function requireAdmin(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.auth || req.auth.role !== 'ADMIN' || !req.admin) {
    next(new AppError('Admin access required', 403, 'FORBIDDEN'));
    return;
  }
  next();
}

export function requireRetailer(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.auth || req.auth.role !== 'RETAILER' || !req.retailer) {
    next(new AppError('Retailer access required', 403, 'FORBIDDEN'));
    return;
  }
  next();
}

export function requireApprovedRetailer(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.auth || req.auth.role !== 'RETAILER' || !req.retailer) {
    next(new AppError('Retailer access required', 403, 'FORBIDDEN'));
    return;
  }
  if (req.retailer.status !== 'APPROVED') {
    next(
      new AppError(
        `Your retailer account status is ${req.retailer.status}. Admin approval is required to access wholesale pricing and place orders.`,
        403,
        'RETAILER_NOT_APPROVED',
        { status: req.retailer.status, rejectionReason: req.retailer.rejectionReason }
      )
    );
    return;
  }
  next();
}
