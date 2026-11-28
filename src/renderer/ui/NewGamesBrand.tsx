import type { JSX } from "react";
import identity from "../../shared/product-identity.json" with { type: "json" };
/** The Mixel website mark, shared by the desktop's own surfaces. */
export function NewGamesMark({ size = 28 }: { size?: number }): JSX.Element {
  return (
    <img
      alt=""
      src="./media/mixel-mark.png"
      width={size}
      height={size}
      style={{
        width: size,
        height: size,
        objectFit: "contain",
        flexShrink: 0,
      }}
    />
  );
}
/** Wordmark for the desktop shell, independent of plugin/provider attribution marks. */
export function NewGamesBrand(): JSX.Element {
  return (
    <span data-newgames-brand className="inline-flex items-center gap-2 whitespace-nowrap font-semibold text-ink">
      <NewGamesMark />
      {identity.productName}
    </span>
  );
}
