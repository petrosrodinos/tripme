import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva("inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[background,filter,color] duration-100 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 cursor-pointer", {
  variants: {
    variant: {
      default: "bg-primary text-primary-foreground hover:brightness-[.92]",
      destructive: "bg-error text-white hover:brightness-[.92]",
      "destructive-outline": "border border-error/40 text-error bg-transparent hover:bg-error/5",
      outline: "border border-hairline bg-canvas text-ink hover:bg-ink/[.06]",
      secondary: "border border-hairline bg-canvas text-ink hover:bg-ink/[.06]",
      soft: "bg-surface-card text-ink hover:bg-surface-strong",
      ghost: "text-ink hover:bg-ink/[.06]",
      link: "text-primary underline-offset-4 hover:underline",
    },
    size: {
      default: "h-11 px-5",
      sm: "h-9 rounded-full px-3",
      lg: "h-12 px-6 text-base",
      icon: "h-11 w-11 rounded-full [&_svg]:size-5",
      "icon-sm": "h-9 w-9 rounded-full",
    },
  },
  defaultVariants: {
    variant: "default",
    size: "default",
  },
});

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, loading = false, asChild = false, children, disabled, ...props }, ref) => {
  if (asChild) {
    return (
      <Slot className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} disabled={loading || disabled}>
      {loading && <Loader className="animate-spin" />}
      {children}
    </button>
  );
});
Button.displayName = "Button";

export { Button, buttonVariants };
