import { defineEntity, OptionalProps, p, type Ref } from '@mikro-orm/core';

import { Customer } from './customer.entity.js';

export class Address {
  [OptionalProps]?: 'id' | 'createdAt' | 'updatedAt';

  id: string;
  customer: Ref<Customer>;
  street: string;
  city: string;
  postalCode: string;
  country: string;
  createdAt: Date;
  updatedAt: Date;
}

export const AddressSchema = defineEntity({
  class: Address,
  tableName: 'addresses',
  properties: {
    id: p.uuid().primary().defaultRaw('gen_random_uuid()'),
    customer: () => p.manyToOne(Customer).ref().fieldName('customer_id').deleteRule('cascade'),
    street: p.string().length(255),
    city: p.string().length(255),
    postalCode: p.string().length(32).fieldName('postal_code'),
    country: p.string().length(255),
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
