import { HttpException, HttpStatus } from '@nestjs/common';
import { ErrorCodes } from '@/shared/config/error-codes';

export class IntegrationUnavailableError extends HttpException {
    constructor(
        public readonly integration: string,
        reason = 'temporarily unavailable',
    ) {
        super({ message: `${integration} is ${reason}`, code: ErrorCodes.Integrations.UNAVAILABLE, integration }, HttpStatus.SERVICE_UNAVAILABLE);
    }
}

export class BudgetExhaustedError extends HttpException {
    constructor(public readonly integration: string) {
        super({ message: `Daily budget for ${integration} reached`, code: ErrorCodes.Integrations.BUDGET_EXHAUSTED, integration }, HttpStatus.SERVICE_UNAVAILABLE);
    }
}

export const isDegradation = (e: unknown) => e instanceof IntegrationUnavailableError || e instanceof BudgetExhaustedError;
