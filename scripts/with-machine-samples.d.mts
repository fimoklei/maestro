type Command = { file: string; args: string[] };

export function windowsSampler(): Command;

export function runWithSamples(given: {
  command: Command;
  sampler?: Command;
  print?: (line: string) => void;
}): Promise<number>;
