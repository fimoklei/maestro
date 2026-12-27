export const textToLf = (text: string): string => text.replaceAll("\r\n", "\n");

export const bytesToLf = (bytes: Buffer): Buffer =>
  Buffer.from(textToLf(bytes.toString("latin1")), "latin1");
