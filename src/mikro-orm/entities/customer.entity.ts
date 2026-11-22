import { Collection, defineEntity, OptionalProps, p } from '@mikro-orm/core';

import { Address } from './address.entity.js';
import { Order } from './order.entity.js';

export class Customer {
  [OptionalProps]?: 'id' | 'level' | 'createdAt' | 'updatedAt';

  id: string;
  firstName: string;
  lastName: string;
  email: string;
  level: number;
  addresses = new Collection<Address>(this);
  orders = new Collection<Order>(this);
  createdAt: Date;
  updatedAt: Date;
}

export const CustomerSchema = defineEntity({
  class: Customer,
  tableName: 'customers',
  properties: {
    id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
    firstName: p.string().length(255).fieldName('first_name'),
    lastName: p.string().length(255).fieldName('last_name'),
    email: p.string().length(255),
    level: p.integer().default(0),
    addresses: () => p.oneToMany(Address).mappedBy('customer'),
    orders: () => p.oneToMany(Order).mappedBy('customer'),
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
