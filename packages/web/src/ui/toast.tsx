import { Toaster, toast } from "sonner";
import { motionMark } from "./motion";
import type { Copy } from "./phrase";
import { PhraseText } from "./phrase-text";

// Success only: everything else is a Notice, so no other level is exposed.

/** Announce a success the reader may miss: a removed row, a result elsewhere. */
export function showSuccess(sentence: Copy): void {
  toast.success(
    // A name keeps the toast's green ink; only its weight sets it apart.
    <span className="[&_b]:text-inherit">
      <PhraseText copy={sentence} />
    </span>,
  );
}

/** Mounted once, at the composition root. */
export function ToastHost() {
  return (
    <div className="contents" {...motionMark("toast-in")}>
      <Toaster
        position="bottom-right"
        duration={5000}
        gap={8}
        icons={{
          success: (
            <span aria-hidden="true" className="font-mono text-green-11">
              ✓
            </span>
          ),
        }}
        toastOptions={{
          unstyled: true,
          classNames: {
            toast:
              "flex w-[360px] max-w-full items-start gap-inline rounded-control border border-green-7 bg-green-3 px-cell py-inline font-ui text-green-12 text-row shadow-float",
          },
        }}
      />
    </div>
  );
}
