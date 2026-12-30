import Markdown from "./markdown";

/** Where the short note takes over from the older messages. Opening it shows what the AI was told. */
export function NoteLine({ count, text }: { count: number; text: string }) {
  return (
    <details className="my-2 text-xs text-muted-foreground">
      <summary className="mx-auto w-fit cursor-pointer rounded-md px-2 py-1 hover:text-foreground">{count} older messages now go along as a short note</summary>
      <div className="mt-2 rounded-xl border p-3 text-sm">
        <Markdown text={text} streaming={false} />
      </div>
    </details>
  );
}
