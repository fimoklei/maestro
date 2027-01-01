const OPTIONS = ["--smoke", "--stop"];

export function unknownOptions(args) {
  return args.filter((arg) => !OPTIONS.includes(arg));
}
