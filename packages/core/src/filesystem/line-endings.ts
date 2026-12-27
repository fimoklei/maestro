export const bytesToLf = (bytes: Buffer): Buffer =>
  Buffer.from(bytes.toString("latin1").replaceAll("\r\n", "\n"), "latin1");

export const textToLf = (bytes: Buffer): Buffer =>
  bytes.includes(0) ? bytes : bytesToLf(bytes);
