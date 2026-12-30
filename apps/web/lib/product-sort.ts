// `value` 는 백엔드 SortOption 의 이름이다. 없는 이름을 보내면 상품 목록 전체가 실패한다.
// SOURCE: ../omisys product-service SortOption.java (MAX_PRICE, MIN_PRICE, SALES, NEWEST, REVIEW)
export const PRODUCT_SORTS = [
  { key: 'popular', label: '인기순', value: 'SALES' },
  { key: 'newest', label: '신상품순', value: 'NEWEST' },
  { key: 'price-low', label: '가격 낮은순', value: 'MIN_PRICE' },
] as const

/** 주소의 정렬값은 누구나 바꿀 수 있으므로 모르는 값이면 기본 정렬을 쓴다. */
export function backendSort(key: string | undefined): string {
  return (PRODUCT_SORTS.find((sort) => sort.key === key) ?? PRODUCT_SORTS[0]).value
}
