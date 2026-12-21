import { Clock } from "lucide-react";
import { READ_AGE_NAME } from "./band-copy";

export const BandAge = ({ age }: { age: string }) => (
  <span
    data-age
    className="flex flex-none items-center gap-tight whitespace-nowrap text-gray-11 text-meta"
  >
    <Clock
      role="img"
      aria-label={READ_AGE_NAME}
      strokeWidth={1.5}
      className="size-3"
    />
    {age}
  </span>
);
