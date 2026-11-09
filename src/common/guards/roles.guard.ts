import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { AuthenticatedUser } from './jwt-auth.guard';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // Nest exposes the request as `any`; extend it with the authenticated user shape.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
    const req = context.switchToHttp().getRequest() as Request & {
      user?: AuthenticatedUser;
      method?: string;
      path?: string;
    };
    if (
      req.user?.role === 'viewer' &&
      !['GET', 'HEAD', 'OPTIONS'].includes(req.method ?? '') &&
      !(
        req.method === 'PATCH' &&
        /^\/(?:api\/)?notifications\/\d+\/read$/.test(req.path ?? '')
      )
    )
      return false;
    if (!requiredRoles) {
      return true;
    }

    return requiredRoles.includes(req.user?.role ?? '');
  }
}
