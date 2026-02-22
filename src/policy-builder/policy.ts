/**
 * Represents a single RLS policy definition.
 * Used as the intermediate model between the fluent builder API and SQL generation.
 */
export interface PolicyDefinition {
  /** Table name the policy applies to. */
  table: string;
  /** Policy name. Auto-generated if not specified. */
  name?: string;
  /** RLS USING expression (for SELECT/UPDATE/DELETE). */
  using: string;
  /** RLS WITH CHECK expression (for INSERT/UPDATE). */
  withCheck?: string;
  /** Roles the policy applies to. Default: PUBLIC. */
  roles?: string[];
  /** Whether to ENABLE and FORCE RLS on the table. Default: true. */
  enableRls?: boolean;
  /** Commands the policy applies to. Default: ALL. */
  command?: 'ALL' | 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE';
}

