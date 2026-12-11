import { BRAND_NAME } from "@/config/brand";
import { cn } from "@/lib/utils";

export const BRAND_WORDMARK = {
  width: 877,
  height: 204,
  path: [
    "M0 6H40L107 116L172 6H212V196H164V101L122 179H89L48 102V196H0Z",
    "M242 6H272Q281 6 281 16V45Q281 78 244 93L234 78Q254 66 254 58Q254 54 250 54H244Q234 54 234 44V15Q234 6 242 6Z",
    "M299 6H350V112C350 139 364 154 386 154C409 154 422 139 422 112V6H473V115C473 170 438 203 386 203C334 203 299 170 299 115Z",
    "M493 6H532L612 105V6H659V196H623L541 90V196H493Z",
    "M776 0C832 0 877 45 877 101C877 157 832 203 776 203C720 203 675 157 675 101C675 45 720 0 776 0ZM776 50C746 50 726 73 726 101C726 130 746 154 776 154C805 154 826 130 826 101C826 73 805 50 776 50Z",
  ].join(" "),
};

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${BRAND_WORDMARK.width} ${BRAND_WORDMARK.height}`}
      aria-hidden="true"
      focusable="false"
      className={cn("fill-current", className)}
    >
      <path fillRule="evenodd" d={BRAND_WORDMARK.path} />
    </svg>
  );
}

/** Векторный знак и надпись. Размер всей композиции задаёт размер шрифта. */
export function Logo({
  className,
  showName = true,
  monochrome = false,
}: {
  className?: string;
  showName?: boolean;
  monochrome?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-end gap-[0.34em] text-[1.0625rem] leading-none",
        !monochrome && "text-foreground",
        className,
      )}
    >
      <svg
        viewBox="0 0 440 382"
        aria-hidden="true"
        focusable="false"
        className={cn("h-[1.47em] w-auto shrink-0 fill-current", !monochrome && "text-primary")}
      >
        <path d="M0 61Q0 46 15 41L156 1Q180-5 180 18V117L302 82Q324 76 324 98V161L415 135Q438 129 438 152V337Q438 351 422 356L333 381Q311 387 311 365V346L197 381Q175 387 175 365V334L23 378Q0 384 0 362Z" />
      </svg>
      {showName && <BrandWordmark className="mb-[0.045em] h-[0.78em] w-auto shrink-0" />}
      <span className="sr-only">{BRAND_NAME}</span>
    </span>
  );
}
