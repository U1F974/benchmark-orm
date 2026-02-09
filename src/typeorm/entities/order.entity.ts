import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

import type { Customer } from './customer.entity.js';
import type { Product } from './product.entity.js';

@Entity('orders')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @JoinColumn({ name: 'customer_id', referencedColumnName: 'id' })
  @ManyToOne('Customer', { onDelete: 'CASCADE' })
  customer: Customer;

  @Column({ name: 'total_amount', type: 'decimal' })
  totalAmount: string;

  @Column({ type: 'varchar', length: 9 })
  status: 'pending' | 'shipped' | 'delivered' | 'cancelled';

  @ManyToMany('Product')
  @JoinTable({
    name: 'order_products',
    joinColumn: { name: 'order_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'product_id', referencedColumnName: 'id' },
  })
  products: Product[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
