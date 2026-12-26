import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError)
export class DatabaseExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    let status = HttpStatus.BAD_REQUEST;
    let message = 'Could not save to the database. Check your input and try again.';

    if (exception.code === 'P2002') {
      status = HttpStatus.CONFLICT;
      message = 'An entry with that name already exists.';
    } else if (exception.code === 'P2003') {
      status = HttpStatus.BAD_REQUEST;
      message = 'Selected group or item no longer exists. Refresh and try again.';
    } else if (exception.code === 'P2025') {
      status = HttpStatus.NOT_FOUND;
      message = 'Record not found.';
    } else if (exception.code === 'P1001' || exception.code === 'P1017' || exception.code === 'P2024') {
      status = HttpStatus.SERVICE_UNAVAILABLE;
      message = 'Database connection timed out. Please try again.';
    }

    this.logger.error(`Prisma error ${exception.code}: ${exception.message}`);

    response.status(status).json({
      success: false,
      statusCode: status,
      code: exception.code,
      message,
      timestamp: new Date().toISOString(),
    });
  }
}
