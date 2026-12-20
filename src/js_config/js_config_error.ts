/** A failure in the JS config, with the file and line it came from (line is null when V8 gave none). */
export class JsConfigError extends Error {
  constructor(
    readonly file: string,
    readonly line: number | null,
    message: string,
  ) {
    super(message);
    this.name = "JsConfigError";
  }
}
