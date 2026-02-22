import { HttpException, HttpStatus } from '@nestjs/common';
import { TenantNotFoundError } from '../../../src/errors/tenant-not-found.error';
import { TenantSessionError } from '../../../src/errors/tenant-session.error';

describe('Error Types', () => {
  describe('TenantNotFoundError', () => {
    it('should extend HttpException with 403 status', () => {
      const error = new TenantNotFoundError();
      expect(error).toBeInstanceOf(HttpException);
      expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
    });

    it('should have descriptive message', () => {
      const error = new TenantNotFoundError();
      const response = error.getResponse();
      const message =
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        typeof response === 'string' ? response : (response as any).message ?? response;
      expect(String(message).toLowerCase()).toContain('tenant');
    });

    it('should accept custom message', () => {
      const error = new TenantNotFoundError('custom msg');
      const response = error.getResponse();
      const message =
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        typeof response === 'string' ? response : (response as any).message ?? response;
      expect(String(message)).toBe('custom msg');
    });
  });

  describe('TenantSessionError', () => {
    const cause = new Error('connection lost');

    it('should include session variable name in message', () => {
      const error = new TenantSessionError('app.tenant', cause);
      const response = error.getResponse();
      const message =
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        typeof response === 'string' ? response : (response as any).message ?? response;
      expect(String(message)).toContain('app.tenant');
    });

    it('should wrap original error', () => {
      const error = new TenantSessionError('app.tenant', cause);
      expect(error.cause).toBe(cause);
    });
  });
});

