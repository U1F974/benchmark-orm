import { Collection, defineEntity, OptionalProps, p, type Ref } from '@mikro-orm/core';

import { Customer } from './customer.entity.js';
import { Product } from './product.entity.js';

export type OrderStatus = 'pending' | 'shipped' | 'delivered' | 'cancelled';

export class Order {
  [OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

  id: string;
  customer: Ref<Customer>;
  totalAmount: string;
  status: OrderStatus;
  products = new Collection<Product>(this);
  createdAt: Date;
  updatedAt: Date;
}

export const OrderSchema = defineEntity({
  class: Order,
  tableName: 'orders',
  properties: {
    id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
    customer: () => p.manyToOne(Customer).ref().fieldName('customer_id').deleteRule('cascade'),
    totalAmount: p.decimal().fieldName('total_amount'),
    status: p.string().length(9).$type<OrderStatus>(),
    products: () => p.manyToMany(Product).pivotTable('order_products'),
    createdAt: p
      .datetime()
      .columnType('timestamptz')
      .fieldName('created_at')
      .defaultRaw('now()')
      .onCreate(() => new Date()),
    updatedAt: p
      .datetime()
      .columnType('timestamptz')
      .fieldName('updated_at')
      .defaultRaw('now()')
      .onUpdate(() => new Date()),
  },
});
