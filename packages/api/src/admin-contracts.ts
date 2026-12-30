import { z } from 'zod'

import { deliverySummarySchema, orderStateSchema, productSchema, springPage } from './contracts'

// GET /api/orders/all → Page<OrderResponse.AllOrderGetResponse>
export const adminOrderSchema = z.object({
  orderId: z.number().int(),
  userId: z.number().int(),
  orderNo: z.string().nullable().optional(),
  orderState: orderStateSchema,
  productIds: z.array(z.string()),
  totalQuantity: z.number().int(),
  invoiceNumber: z.string().nullable().optional(),
  orderDate: z.string(),
})
export type AdminOrder = z.infer<typeof adminOrderSchema>
export const adminOrderPageSchema = springPage(adminOrderSchema)

// GET /api/deliveries/all → Page<DeliveryResponse.AdminGet>
export const adminDeliverySchema = deliverySummarySchema.extend({
  userId: z.number().int(),
  createdAt: z.string().nullable().optional(),
})
export type AdminDelivery = z.infer<typeof adminDeliverySchema>
export const adminDeliveryPageSchema = springPage(adminDeliverySchema)

// GET /api/products → Page<ProductResponse>. 상품 하나의 이미지 주소가 잘못돼도 목록은 보여야 고칠 수 있다.
export const adminProductSchema = productSchema.pick({
  productId: true,
  productName: true,
  brandName: true,
  originalPrice: true,
  discountedPrice: true,
  stock: true,
  soldout: true,
  public: true,
})
export type AdminProduct = z.infer<typeof adminProductSchema>
export const adminProductPageSchema = springPage(adminProductSchema)
