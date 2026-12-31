'use client';

import * as React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SelectPlacementContextValue {
  avoidCollisions: boolean;
  maxHeightPx?: number;
  setTriggerEl: (el: HTMLElement | null) => void;
}

const SelectPlacementContext = React.createContext<SelectPlacementContextValue>({
  avoidCollisions: true,
  maxHeightPx: undefined,
  setTriggerEl: () => {},
});

function Select({
  onOpenChange,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof SelectPrimitive.Root>) {
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const [placement, setPlacement] = React.useState<{
    avoidCollisions: boolean;
    maxHeightPx?: number;
  }>({ avoidCollisions: true, maxHeightPx: undefined });

  const handleOpenChange = (open: boolean) => {
    if (open && triggerRef.current && typeof window !== 'undefined') {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 12;
      const spaceAbove = rect.top - 12;
      if (spaceBelow >= 170 || spaceBelow >= spaceAbove) {
        setPlacement({
          avoidCollisions: false,
          maxHeightPx: Math.max(120, Math.min(224, Math.floor(spaceBelow))),
        });
      } else {
        setPlacement({
          avoidCollisions: true,
          maxHeightPx: Math.max(120, Math.min(224, Math.floor(spaceAbove))),
        });
      }
    }
    onOpenChange?.(open);
  };

  return (
    <SelectPlacementContext.Provider
      value={{
        avoidCollisions: placement.avoidCollisions,
        maxHeightPx: placement.maxHeightPx,
        setTriggerEl: (el) => {
          triggerRef.current = el;
        },
      }}
    >
      <SelectPrimitive.Root onOpenChange={handleOpenChange} {...props}>
        {children}
      </SelectPrimitive.Root>
    </SelectPlacementContext.Provider>
  );
}

const SelectGroup = SelectPrimitive.Group;
const SelectValue = SelectPrimitive.Value;

const SelectTrigger = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, ...props }, ref) => {
  const { setTriggerEl } = React.useContext(SelectPlacementContext);
  const combinedRef = React.useCallback(
    (node: React.ComponentRef<typeof SelectPrimitive.Trigger> | null) => {
      setTriggerEl(node);
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref, setTriggerEl]
  );

  return (
    <SelectPrimitive.Trigger
      ref={combinedRef}
      className={cn(
        'flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-white px-3 py-1.5 text-sm text-slate-900 shadow-2xs transition-all placeholder:text-slate-400 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600/15 focus:border-blue-600 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1 dark:border-slate-700 dark:bg-slate-950/70 dark:text-slate-100 dark:hover:border-slate-600 cursor-pointer',
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="h-4 w-4 text-slate-400 shrink-0" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
});
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName;

const SelectContent = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(
  (
    {
      className,
      children,
      position = 'popper',
      side = 'bottom',
      sideOffset = 4,
      collisionPadding = 12,
      avoidCollisions,
      style,
      ...props
    },
    ref
  ) => {
    const placement = React.useContext(SelectPlacementContext);
    const resolvedAvoid = avoidCollisions ?? placement.avoidCollisions;
    const maxHeightStyle = placement.maxHeightPx
      ? `${placement.maxHeightPx}px`
      : 'min(14rem, var(--radix-select-content-available-height))';

    return (
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          ref={ref}
          position={position}
          side={side}
          sideOffset={sideOffset}
          collisionPadding={collisionPadding}
          avoidCollisions={resolvedAvoid}
          style={{ maxHeight: maxHeightStyle, ...style }}
          className={cn(
            'relative z-50 min-w-[8rem] overflow-hidden rounded-lg border border-slate-200 bg-white text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100',
            className
          )}
          {...props}
        >
          <SelectPrimitive.Viewport
            style={{ maxHeight: maxHeightStyle }}
            className={cn(
              'overflow-y-auto p-1',
              position === 'popper' && 'w-full min-w-[var(--radix-select-trigger-width)]'
            )}
          >
            {children}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    );
  }
);
SelectContent.displayName = SelectPrimitive.Content.displayName;

const SelectItem = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex w-full cursor-pointer select-none items-center rounded-md py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-slate-100 focus:text-slate-900 dark:focus:bg-slate-800 dark:focus:text-slate-100 data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
      className
    )}
    {...props}
  >
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-4 w-4 text-blue-600" />
      </SelectPrimitive.ItemIndicator>
    </span>
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
));
SelectItem.displayName = SelectPrimitive.Item.displayName;

export { Select, SelectGroup, SelectValue, SelectTrigger, SelectContent, SelectItem };
