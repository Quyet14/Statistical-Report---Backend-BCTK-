import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('notifications')
@Index(['taskId', 'userId', 'notificationDate', 'eventKey'], { unique: true })
export class NotificationEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  taskId: number;

  @Column({ type: 'int' })
  userId: number;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'varchar', length: 30 })
  type: 'upcoming' | 'overdue' | 'mention' | 'handoff' | 'approval';

  @Column({ type: 'varchar', length: 100, default: 'reminder' })
  eventKey: string;
  @Column({ type: 'varchar', length: 255, nullable: true }) href?: string;

  @Column({ type: 'date' })
  notificationDate: string;

  @Column({ type: 'datetime', nullable: true })
  readAt?: Date;

  @CreateDateColumn({ type: 'datetime' })
  createdAt: Date;
}
