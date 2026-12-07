/** 官方 clone 用的圆形图标按钮（带 tooltip） */
import * as Tooltip from '@radix-ui/react-tooltip'
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '../lib/cn'

export type TooltipIconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tooltip: string
  side?: 'top' | 'bottom' | 'left' | 'right'
}

export const TooltipIconButton = forwardRef<HTMLButtonElement, TooltipIconButtonProps>(
  ({ children, tooltip, side = 'bottom', className, ...rest }, ref) => (
    <Tooltip.Provider delayDuration={300}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            {...rest}
            ref={ref}
            className={cn(
              'flex size-8 items-center justify-center rounded-lg text-[#5d5d5d] transition-colors hover:bg-black/[0.07] dark:text-[#cdcdcd] dark:hover:bg-white/15',
              className,
            )}
          >
            {children}
            <span className="sr-only">{tooltip}</span>
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side={side}
            sideOffset={6}
            className="z-50 rounded-md bg-[#0d0d0d] px-2 py-1 text-xs text-white shadow-md dark:bg-[#ececec] dark:text-[#0d0d0d]"
          >
            {tooltip}
            <Tooltip.Arrow className="fill-[#0d0d0d] dark:fill-[#ececec]" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  ),
)
TooltipIconButton.displayName = 'TooltipIconButton'
