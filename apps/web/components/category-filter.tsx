'use client'

import type { Category } from '@omi/api'

import { SortSheet } from './sort-sheet'
import { useUrlParam } from './use-url-param'

const ALL = ''
const SORTS = [
  { key: 'popular', label: '인기순' },
  { key: 'newest', label: '신상품순' },
  { key: 'price-low', label: '가격 낮은순' },
] as const

interface CategoryFilterProps { categories: readonly Category[]; resultText?: string }

export function CategoryFilter({ categories, resultText }: CategoryFilterProps) {
  const category = useUrlParam('categoryId', ALL)
  const sort = useUrlParam('sort', SORTS[0].key)
  const pending = category.pending || sort.pending
  const parent = categories.find((item) => (
    String(item.categoryId) === category.value || item.subCategories?.some((sub) => String(sub.categoryId) === category.value)
  ))
  const subCategories = parent?.subCategories ?? []

  return (
    <div aria-busy={pending} className="listing-filter">
      <div aria-label="카테고리" className="filter-bar" role="group">
        <button aria-pressed={category.value === ALL} onClick={() => category.select(ALL)} type="button">전체</button>
        {categories.map((item) => (
          // 상품은 하위 카테고리에만 달려 있고 서버는 정확히 같은 번호만 찾는다. 상위를 고르면 첫 하위를 연다.
          <button aria-pressed={item === parent} key={item.categoryId} onClick={() => category.select(String(item.subCategories?.[0]?.categoryId ?? item.categoryId))} type="button">{item.name}</button>
        ))}
      </div>
      {parent && subCategories.length > 0 ? (
        <div aria-label={`${parent.name} 하위 카테고리`} className="filter-bar is-sub" role="group">
          {subCategories.map((item) => (
            <button aria-pressed={String(item.categoryId) === category.value} key={item.categoryId} onClick={() => category.select(String(item.categoryId))} type="button">{item.name}</button>
          ))}
        </div>
      ) : null}
      <div className="listing-toolbar">
        <span aria-live="polite">{pending ? '불러오는 중' : resultText}</span>
        <SortSheet onSelect={sort.select} options={SORTS} value={sort.value} />
      </div>
    </div>
  )
}
