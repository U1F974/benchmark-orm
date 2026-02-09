import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import type { Customer } from './customer.entity.js';

@Entity('addresses')
export class Address {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @JoinColumn({ name: 'customer_id', referencedColumnName: 'id' })
  @ManyToOne('Customer', { onDelete: 'CASCADE' })
  customer: Customer;

  @Column({ type: 'varchar', length: 255 })
  street: string;

  @Column({ type: 'varchar', length: 255 })
  city: string;

  @Column({ name: 'postal_code', type: 'varchar', length: 32 })
  postalCode: string;

  @Column({ type: 'varchar', length: 255 })
  country: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
