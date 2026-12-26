import { LoggerService } from '@nestjs/common';

export class StructuredLogger implements LoggerService {
  log(message: string, context?: string) {
    console.log(JSON.stringify({ level: 'INFO', context, message, timestamp: new Date().toISOString() }));
  }
  error(message: string, trace?: string, context?: string) {
    console.error(JSON.stringify({ level: 'ERROR', context, message, trace, timestamp: new Date().toISOString() }));
  }
  warn(message: string, context?: string) {
    console.warn(JSON.stringify({ level: 'WARN', context, message, timestamp: new Date().toISOString() }));
  }
}
