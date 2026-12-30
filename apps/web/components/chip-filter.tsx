'use client'

import { useUrlParam } from './use-url-param'

export interface ChipFilterItem { key: string; label: string }

interface ChipFilterProps {
  items: readonly ChipFilterItem[]
  param: string
  label: string
  defaultKey?: string
}

export function ChipFilter({ items, param, label, defaultKey = items[0]?.key ?? '' }: ChipFilterProps) {
  const { value, select } = useUrlParam(param, defaultKey)

  return (
    <div aria-label={label} className="filter-bar" role="group">
      {items.map((item) => (
        <button aria-pressed={value === item.key} key={item.key} onClick={() => select(item.key)} type="button">
          {item.label}
        </button>
      ))}
    </div>
  )
}
