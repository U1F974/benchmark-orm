import { Collection, defineEntity, OptionalProps, p } from '@mikro-orm/core';

import { Order } from './order.entity.js';

export class Product {
  [OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

  id: string;
  name: string;
  price: string;
  orders = new Collection<Order>(this);
  createdAt: Date;
  updatedAt: Date;
}

export const ProductSchema = defineEntity({
  class: Product,
  tableName: 'products',
  properties: {
    id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
    name: p.string().length(255),
    price: p.decimal(),
    orders: () => p.manyToMany(Order).mappedBy('products'),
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
