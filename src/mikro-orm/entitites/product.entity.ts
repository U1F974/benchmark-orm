import { Collection, Entity, ManyToMany, PrimaryKey, Property } from '@mikro-orm/core';

import type { Order } from './order.entity.js';

@Entity({ tableName: 'products' })
export class Product {
  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id: string;

  @Property({ type: 'varchar', length: 255 })
  name: string;

  @Property({ type: 'decimal' })
  price: string;

  @ManyToMany({ entity: 'Order', mappedBy: 'products' })
  orders = new Collection<Order>(this);

  @Property({ fieldName: 'created_at', type: 'timestamptz', onCreate: () => new Date(), defaultRaw: 'now()' })
  createdAt: Date;

  @Property({ fieldName: 'updated_at', type: 'timestamptz', onUpdate: () => new Date(), defaultRaw: 'now()' })
  updatedAt: Date;
}
