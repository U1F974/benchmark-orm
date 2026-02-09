import { Entity, ManyToOne, PrimaryKey, Property, Ref } from '@mikro-orm/core';

import type { Customer } from './customer.entity.js';

@Entity({ tableName: 'addresses' })
export class Address {
  @PrimaryKey({ type: 'uuid', defaultRaw: 'gen_random_uuid()' })
  id: string;

  @ManyToOne({ entity: 'Customer', fieldName: 'customer_id', type: 'uuid' })
  customer: Ref<Customer>;;

  @Property({ type: 'varchar', length: 255 })
  street: string;

  @Property({ type: 'varchar', length: 255 })
  city: string;

  @Property({ fieldName: 'postal_code', type: 'varchar', length: 32 })
  postalCode: string;

  @Property({ type: 'varchar', length: 255 })
  country: string;

  @Property({ fieldName: 'created_at', type: 'timestamptz', onCreate: () => new Date(), defaultRaw: 'now()' })
  createdAt: Date;

  @Property({ fieldName: 'updated_at', type: 'timestamptz', onUpdate: () => new Date(), defaultRaw: 'now()' })
  updatedAt: Date;
}
