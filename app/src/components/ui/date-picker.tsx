import { forwardRef, useState, type ButtonHTMLAttributes } from "react";
import { format, isValid, parse } from "date-fns";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const VALUE_FORMAT = "yyyy-MM-dd";

const toDate = (v?: string): Date | undefined => {
  if (!v) return undefined;
  const d = parse(v, VALUE_FORMAT, new Date());
  return isValid(d) ? d : undefined;
};

interface DatePickerProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value" | "onChange" | "min" | "max"> {
  /** "YYYY-MM-DD", or "" when empty. */
  value: string;
  onChange: (value: string) => void;
  /** Inclusive bounds, "YYYY-MM-DD". */
  min?: string;
  max?: string;
  placeholder?: string;
}

/** Date field: a button that opens the shared Calendar in a popover. Value is a local "YYYY-MM-DD" string. */
export const DatePicker = forwardRef<HTMLButtonElement, DatePickerProps>(({ value, onChange, min, max, placeholder = "Pick a date", className, ...props }, ref) => {
  const [open, setOpen] = useState(false);
  const selected = toDate(value);
  const from = toDate(min);
  const to = toDate(max);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={ref}
          type="button"
          {...props}
          className={cn(
            "flex h-11 w-full min-w-0 items-center justify-between gap-2 rounded-[10px] border border-hairline bg-canvas px-3 text-left text-base tabular-nums text-ink outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20 disabled:opacity-50",
            !selected && "text-muted-soft",
            className,
          )}
        >
          <span className="truncate">{selected ? format(selected, "MMM d, yyyy") : placeholder}</span>
          <CalendarDays className="size-4 flex-none text-muted-text" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected ?? to ?? from}
          disabled={[...(from ? [{ before: from }] : []), ...(to ? [{ after: to }] : [])]}
          onSelect={(d) => {
            if (!d) return;
            onChange(format(d, VALUE_FORMAT));
            setOpen(false);
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  );
});
DatePicker.displayName = "DatePicker";
