import { Collection, Entity, ManyToMany, ManyToOne, PrimaryKey, Property, type Ref } from '@mikro-orm/core';

import type { Customer } from './customer.entity.js';
import type { Product } from './product.entity.js';

@Entity({ tableName: 'orders' })
export class Order {
  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id: string;

  @ManyToOne({ entity: 'Customer', fieldName: 'customer_id', type: 'uuid' })
  customer: Ref<Customer>;

  @Property({ fieldName: 'total_amount', type: 'decimal' })
  totalAmount: string;

  @Property({ type: 'varchar', length: 9 })
  status: 'pending' | 'shipped' | 'delivered' | 'cancelled';

  @ManyToMany({ entity: 'Product', pivotTable: 'order_products' })
  products = new Collection<Product>(this);

  @Property({ fieldName: 'created_at', type: 'timestamptz', onCreate: () => new Date(), defaultRaw: 'now()' })
  createdAt: Date;

  @Property({ fieldName: 'updated_at', type: 'timestamptz', onUpdate: () => new Date(), defaultRaw: 'now()' })
  updatedAt: Date;
}
