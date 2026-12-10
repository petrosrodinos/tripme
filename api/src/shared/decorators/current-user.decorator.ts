import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface AuthUser {
    id: string;
    role: string;
}

export const CurrentUser = createParamDecorator((data: keyof AuthUser | undefined, ctx: ExecutionContext) => {
    const user = ctx.switchToHttp().getRequest().user as AuthUser | undefined;
    return data ? user?.[data] : user;
});
