import { Collection, Entity, OneToMany, OptionalProps, PrimaryKey, Property } from '@mikro-orm/core';

import type { Address } from './address.entity.js';
import type { Order } from './order.entity.js';

@Entity({ tableName: 'customers' })
export class Customer {
  [OptionalProps]: 'id' | 'createdAt' | 'updatedAt' | 'level';

  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id: string;

  @Property({ fieldName: 'first_name', type: 'varchar', length: 255 })
  firstName: string;

  @Property({ fieldName: 'last_name', type: 'varchar', length: 255 })
  lastName: string;

  @Property({ type: 'varchar', length: 255 })
  email: string;

  @Property({ type: 'int', default: 0 })
  level: number;

  @OneToMany({ entity: 'Address', mappedBy: 'customer' })
  addresses = new Collection<Address>(this);

  @OneToMany({ entity: 'Order', mappedBy: 'customer' })
  orders = new Collection<Order>(this);

  @Property({ fieldName: 'created_at', type: 'timestamptz', onCreate: () => new Date(), defaultRaw: 'now()' })
  createdAt: Date;

  @Property({ fieldName: 'updated_at', type: 'timestamptz', onUpdate: () => new Date(), defaultRaw: 'now()' })
  updatedAt: Date;
}
