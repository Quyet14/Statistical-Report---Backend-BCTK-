import * as bcrypt from 'bcrypt';
import {
  BeforeInsert,
  BeforeUpdate,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 64, nullable: true, unique: true })
  employeeCode?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, select: false })
  password?: string;

  @Column({
    type: 'enum',
    enum: ['admin', 'manager', 'staff', 'leader', 'viewer'],
    default: 'staff',
  })
  role: 'admin' | 'manager' | 'staff' | 'leader' | 'viewer';

  @Column({ type: 'int', nullable: true })
  branchId?: number;

  @Column({ type: 'int', nullable: true })
  departmentId?: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  tokenVersion: number;

  @Column({ type: 'boolean', default: false })
  mustChangePassword: boolean;

  @CreateDateColumn({ type: 'datetime', nullable: true })
  createdAt?: Date;

  @BeforeInsert()
  @BeforeUpdate()
  async hashPassword() {
    if (this.password && !this.password.startsWith('$2')) {
      this.password = await bcrypt.hash(this.password, 12);
    }
  }
}
