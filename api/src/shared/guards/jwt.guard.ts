import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JsonWebTokenError, TokenExpiredError } from 'jsonwebtoken';

@Injectable()
export class JwtGuard extends AuthGuard('jwt') {
    getRequest(context: ExecutionContext) {
        return context.switchToHttp().getRequest();
    }

    handleRequest<TUser = any>(err: any, user: any, info: any): TUser {
        if (info instanceof TokenExpiredError) {
            throw new UnauthorizedException({ message: 'Access token expired', code: 'token_expired' });
        }

        if (info instanceof JsonWebTokenError) {
            throw new UnauthorizedException({ message: 'Invalid token', code: 'invalid_token' });
        }

        if (err || !user) {
            throw new UnauthorizedException({ message: 'Authentication required', code: 'authentication_required' });
        }

        return user;
    }
}
