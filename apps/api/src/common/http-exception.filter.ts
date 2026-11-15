import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';
import { DomainError, type DomainErrorCode } from '@spendwise/domain';

const DOMAIN_STATUS: Record<DomainErrorCode, number> = {
  FORBIDDEN: HttpStatus.FORBIDDEN,
  SELF_APPROVAL: HttpStatus.FORBIDDEN,
  ELEVATED_APPROVAL_REQUIRED: HttpStatus.FORBIDDEN,
  INVALID_TRANSITION: HttpStatus.CONFLICT,
  NOT_EDITABLE: HttpStatus.CONFLICT,
  REASON_REQUIRED: HttpStatus.BAD_REQUEST,
  INVALID_AMOUNT: HttpStatus.BAD_REQUEST,
};

/** One error shape for the whole API: { error, message, ...details }. Internals never leak. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof DomainError) {
      return res.status(DOMAIN_STATUS[exception.code]).json({ error: exception.code, message: exception.message });
    }
    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      const status = exception.getStatus();
      return res
        .status(status)
        .json(typeof body === 'string' ? { error: HttpStatus[status], message: body } : normalise(body, status));
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError && exception.code === 'P2002') {
      return res.status(HttpStatus.CONFLICT).json({ error: 'ALREADY_EXISTS', message: 'That value is already taken' });
    }
    if (exception instanceof Prisma.PrismaClientKnownRequestError && exception.code === 'P2025') {
      return res.status(HttpStatus.NOT_FOUND).json({ error: 'NOT_FOUND', message: 'Not found' });
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    return res.status(500).json({ error: 'INTERNAL', message: 'Something went wrong' });
  }
}

function normalise(body: object, status: number) {
  const b = body as Record<string, unknown>;
  const error = typeof b.error === 'string' && /^[A-Z_]+$/.test(b.error) ? b.error : HttpStatus[status];
  return { ...b, error, statusCode: undefined };
}
