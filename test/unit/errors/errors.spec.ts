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

    it('should accept a custom HTTP status code', () => {
      const error = new TenantNotFoundError(undefined, 401);
      expect(error.getStatus()).toBe(401);
    });

    it('should use custom status code with custom message', () => {
      const error = new TenantNotFoundError('unauthorized', 401);
      expect(error.getStatus()).toBe(401);
      const response = error.getResponse();
      const message =
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        typeof response === 'string' ? response : (response as any).message ?? response;
      expect(String(message)).toBe('unauthorized');
    });

    it('should default to 403 when no status code is provided', () => {
      const error = new TenantNotFoundError();
      expect(error.getStatus()).toBe(HttpStatus.FORBIDDEN);
    });

    it('should throw on invalid status code below 400', () => {
      expect(() => new TenantNotFoundError(undefined, 200)).toThrow(
        /Invalid HTTP status code 200/,
      );
    });

    it('should throw on invalid status code above 599', () => {
      expect(() => new TenantNotFoundError(undefined, 600)).toThrow(
        /Invalid HTTP status code 600/,
      );
    });

    it('should throw on non-integer status code', () => {
      expect(() => new TenantNotFoundError(undefined, 403.5)).toThrow(
        /Invalid HTTP status code 403.5/,
      );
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

