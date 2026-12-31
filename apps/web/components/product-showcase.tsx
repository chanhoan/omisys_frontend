import type { ProductListItem } from '@omi/api'
import { formatWon } from '@omi/domain'
import Image from 'next/image'
import Link from 'next/link'

import { Sentences } from './sentences'

interface ProductShowcaseProps {
  products: readonly ProductListItem[]
}

const sentences = ['형태는 유지하고 움직임은 방해하지 않는 소재.', '이번 시즌 신상품을 만나보세요.'] as const

export function ProductShowcase({ products }: ProductShowcaseProps) {
  const hero = products[0]
  if (!hero) return null

  const href = `/products/${hero.productId}`

  return (
    <section className="showcase">
      <div className="showcase-copy">
        <h1><span>조용한 형태,</span><span>매일의 움직임.</span></h1>
        <div>
          <p className="showcase-product"><span>{hero.productName}</span> <strong>{formatWon(hero.discountedPrice)}</strong></p>
          <p className="showcase-lead"><Sentences sentences={sentences} /></p>
          <div className="showcase-actions">
            <Link className="button dark" href="/shop">스토어 보기</Link>
            <Link className="more-link" href="/shop?sort=newest">신상품 살펴보기 ›</Link>
          </div>
        </div>
      </div>
      <div className="showcase-stage">
        <Link className="showcase-hero" href={href}>
          <span className="showcase-image"><Image alt={hero.productName} fill priority sizes="(max-width: 900px) 90vw, 50vw" src={hero.thumbnailImgUrl} /></span>
          <span className="showcase-meta"><span>{hero.productName}</span><strong>{formatWon(hero.discountedPrice)}</strong></span>
        </Link>
      </div>
    </section>
  )
}
