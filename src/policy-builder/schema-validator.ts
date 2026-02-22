/**
 * SQL identifier validation for preventing SQL injection.
 * Validates table names, column names, role names, and policy names.
 */

const SQL_IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

/**
 * Validates that a string is a safe SQL identifier.
 * @param value - The identifier to validate.
 * @param label - Human-readable label for error messages (e.g., "table name").
 * @throws Error if the identifier is invalid.
 */
export function validateIdentifier(value: string, label: string): void {
  if (!value || value.trim().length === 0) {
    throw new Error(`${label} must not be empty`);
  }
  if (!SQL_IDENTIFIER_REGEX.test(value)) {
    throw new Error(
      `Invalid ${label}: "${value}". ` +
        `SQL identifiers must match ${SQL_IDENTIFIER_REGEX.source}`,
    );
  }
}

/**
 * Validates a session variable name (e.g., 'app.current_tenant').
 * Session variables use the format 'namespace.name'.
 * @param value - The session variable to validate.
 * @throws Error if the session variable format is invalid.
 */
export function validateSessionVariable(value: string): void {
  if (!value || value.trim().length === 0) {
    throw new Error('Session variable must not be empty');
  }
  const parts = value.split('.');
  if (parts.length !== 2) {
    throw new Error(
      `Invalid session variable: "${value}". ` +
        `Expected format: "namespace.name" (e.g., "app.current_tenant")`,
    );
  }
  for (const part of parts) {
    validateIdentifier(part, 'session variable segment');
  }
}

/**
 * Detects duplicate policy names in a list of policy definitions.
 * @param policies - Array of policy definitions with names.
 * @throws Error if duplicate policy names are found.
 */
export function detectDuplicatePolicyNames(
  policies: Array<{ name: string; table: string }>,
): void {
  const seen = new Map<string, string>();
  for (const policy of policies) {
    const existing = seen.get(policy.name);
    if (existing) {
      throw new Error(
        `Duplicate policy name "${policy.name}" found on tables "${existing}" and "${policy.table}"`,
      );
    }
    seen.set(policy.name, policy.table);
  }
}

