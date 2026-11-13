export type DomainErrorCode =
  | 'FORBIDDEN'
  | 'INVALID_TRANSITION'
  | 'SELF_APPROVAL'
  | 'REASON_REQUIRED'
  | 'NOT_EDITABLE'
  | 'ELEVATED_APPROVAL_REQUIRED'
  | 'INVALID_AMOUNT';

export class DomainError extends Error {
  constructor(
    public readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
