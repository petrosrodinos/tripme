import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import type { AuthRole } from 'generated/prisma';

@Injectable()
export class RolesGuard implements CanActivate {
    constructor(private reflector: Reflector) {}

    canActivate(context: ExecutionContext): boolean {
        const requiredRoles = this.reflector.getAllAndOverride<AuthRole[]>(ROLES_KEY, [context.getHandler(), context.getClass()]);
        if (!requiredRoles || requiredRoles.length === 0) return true;
        const user = context.switchToHttp().getRequest().user;
        if (!user?.role || !requiredRoles.includes(user.role)) throw new ForbiddenException({ message: 'You do not have access to this resource', code: 'forbidden' });
        return true;
    }
}
