"use client"

import * as React from "react"
import { cn } from "cn"
import { Switch as SwitchPrimitive } from "radix-ui"

function Switch({
  className,
  size = "default",
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default"
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch relative inline-flex shrink-0 items-center rounded-full border-2 transition-colors outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive data-[size=default]:h-6 data-[size=default]:w-11 data-[size=sm]:h-5 data-[size=sm]:w-9 data-checked:border-selected data-checked:bg-selected data-unchecked:border-muted-foreground/45 data-unchecked:bg-transparent data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block rounded-full shadow-sm ring-0 transition-[translate,scale,background-color] duration-500 ease-(--spring) group-active/switch:scale-x-[1.3] motion-reduce:transition-none motion-reduce:group-active/switch:scale-x-100 data-checked:origin-right data-unchecked:origin-left group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 translate-x-[3px] data-checked:translate-x-[calc(100%+5px)] data-checked:bg-selected-foreground data-unchecked:bg-muted-foreground/70"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
