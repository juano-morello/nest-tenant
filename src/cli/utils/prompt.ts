import prompts, { PromptObject } from 'prompts';

/**
 * Wrapper around the `prompts` package for interactive CLI prompts.
 * Provides sensible defaults and handles user cancellation gracefully.
 */

export interface PromptResult<T extends string = string> {
  [key: string]: T | string | boolean | number;
}

/**
 * Run a series of interactive prompts.
 * If the user cancels (Ctrl+C), the process exits with code 0.
 */
export async function runPrompts<T>(
  questions: PromptObject[],
): Promise<T> {
  let cancelled = false;

  const result = await prompts(questions, {
    onCancel: () => {
      cancelled = true;
      return false;
    },
  });

  if (cancelled) {
    console.log('\nOperation cancelled.');
    process.exit(0);
  }

  return result as T;
}

/**
 * Ask a single yes/no confirmation question.
 */
export async function confirm(message: string): Promise<boolean> {
  const result = await runPrompts<{ value: boolean }>([
    {
      type: 'confirm',
      name: 'value',
      message,
      initial: false,
    },
  ]);
  return result.value;
}

