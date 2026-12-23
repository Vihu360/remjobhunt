"use client";

import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** The site's control look: white, a firm border, bold text, 44px tall for touch. */
const CONTROL = "h-11 data-[size=default]:h-11 rounded-[10px] border-[1.5px] border-input bg-white px-3 text-base font-semibold text-foreground shadow-none hover:bg-white";
const ITEM = "py-2 text-base";

// Radix doesn't allow an empty value, so "no choice" travels as this inside the component.
const NONE = "__none__";

export interface Option {
  value: string;
  label: string;
}

/**
 * A shadcn Select. An option whose value is "" stands for "no filter".
 * Inside a form it also submits as `name`, so it works without JavaScript too.
 */
export function FilterSelect({ id, name, value, onChange, options, className, placeholder }: {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  className?: string;
  placeholder?: string;
}) {
  return (
    <Select name={name} value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <SelectTrigger id={id} className={cn(CONTROL, className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-80 rounded-xl border-[1.5px] border-border shadow-lg">
        {options.map((o) => (
          <SelectItem key={o.value || NONE} value={o.value || NONE} className={ITEM}>{o.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A shadcn combobox for long lists: type to narrow it, arrow keys and Enter to pick. */
export function SearchableSelect({ id, value, onChange, options, searchLabel, className }: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: (Option & { hint?: string })[];
  /** Placeholder and accessible name of the search box. */
  searchLabel: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value) ?? options[0];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} variant="outline" role="combobox" aria-expanded={open} className={cn(CONTROL, "justify-between gap-2", className)}>
          <span className="truncate">{selected?.label}</span>
          <ChevronDown className="size-4 opacity-50" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 rounded-xl border-[1.5px] border-border p-0 shadow-lg">
        {/* Matches the start of any word ("kin" finds United Kingdom), or a country code. */}
        <Command filter={(item, search) => (` ${item.toLowerCase()}`.includes(` ${search.trim().toLowerCase()}`) ? 1 : 0)}>
          <CommandInput placeholder={searchLabel} aria-label={searchLabel} className="text-base" />
          <CommandList className="max-h-80">
            <CommandEmpty>No country by that name.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o.value || NONE}
                  value={`${o.label} ${o.value}`}
                  onSelect={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={ITEM}
                >
                  <Check className={cn("size-4", o.value === value ? "opacity-100" : "opacity-0")} aria-hidden />
                  <span className="flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="text-sm text-muted-foreground">{o.hint}</span>}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
