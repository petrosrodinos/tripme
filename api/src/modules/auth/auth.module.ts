import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ResendModule } from '@/integrations/notifications/resend/resend.module';
import { EmailAuthService } from './services/email.service';
import { EmailAuthController } from './controllers/email.controller';
import { PasswordService } from './services/password.service';
import { PasswordController } from './controllers/password.controller';
import { TokenService } from './services/token.service';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
    imports: [PassportModule, JwtModule.register({}), ResendModule],
    providers: [EmailAuthService, PasswordService, TokenService, JwtStrategy],
    controllers: [EmailAuthController, PasswordController],
    exports: [TokenService, PasswordService],
})
export class AuthModule {}
