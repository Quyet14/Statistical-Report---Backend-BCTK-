import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'ui_strings' })
@Index('UQ_ui_strings_key_locale', ['stringKey', 'locale'], { unique: true })
export class UiStringEntity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 160 })
  stringKey: string;

  @Column({ type: 'varchar', length: 12 })
  locale: string;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'char', length: 40 })
  sourceHash: string;

  @Column({ type: 'boolean', default: false })
  reviewed: boolean;

  @UpdateDateColumn({ type: 'datetime' })
  updatedAt: Date;
}
