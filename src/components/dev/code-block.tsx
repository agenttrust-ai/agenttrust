import { CopyButton } from "./copy-button";

/**
 * Text size of the code. "sm" (the default) is what /docs uses; the class
 * order keeps its markup identical to before the option existed.
 */
const CODE_SIZE = {
  sm: "text-xs",
  md: "text-[0.8125rem]",
} as const;

/**
 * A server-rendered code example with a copy button. The scroll area is
 * focusable so long lines can be scrolled from the keyboard.
 */
export function CodeBlock({
  children,
  label = "Code example",
  size = "sm",
}: {
  children: string;
  label?: string;
  size?: keyof typeof CODE_SIZE;
}) {
  return (
    <div className="relative mt-2 rounded-md border border-border bg-surface-2">
      <pre
        tabIndex={0}
        aria-label={label}
        className={`overflow-x-auto rounded-md p-3 pr-20 font-mono ${CODE_SIZE[size]} leading-relaxed`}
      >
        <code>{children}</code>
      </pre>
      <CopyButton text={children} className="absolute top-2 right-2" />
    </div>
  );
}
