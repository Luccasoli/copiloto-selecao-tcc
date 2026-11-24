export class AtsReaderError extends Error {
  readonly operation: string;
  readonly code: string;

  constructor(operation: string, code: string) {
    super(`${operation} rejected: ${code}`);
    this.name = "AtsReaderError";
    this.operation = operation;
    this.code = code;
  }
}
