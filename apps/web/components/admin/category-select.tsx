'use client'

import type { Category } from '@omi/api'

import { useUrlParam } from '../use-url-param'

/** 상품은 하위 카테고리에만 달린다. 하위가 없는 카테고리는 그대로 고를 수 있게 둔다. */
export function leafCategories(categories: readonly Category[]): { id: number; name: string }[] {
  return categories.flatMap((parent) => parent.subCategories?.length
    ? parent.subCategories.map((sub) => ({ id: sub.categoryId, name: `${parent.name} › ${sub.name}` }))
    : [{ id: parent.categoryId, name: parent.name }])
}

export function CategorySelect({ categories }: { categories: readonly Category[] }) {
  const options = leafCategories(categories)
  const { value, select, pending } = useUrlParam('categoryId', String(options[0]?.id ?? ''))
  return (
    <label className="admin-select">카테고리
      <select aria-busy={pending} onChange={(event) => select(event.target.value)} value={value}>
        {options.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select>
    </label>
  )
}
