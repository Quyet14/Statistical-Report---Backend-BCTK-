import { DataSource, EntityManager } from 'typeorm';
type Db = DataSource | EntityManager;
export declare const coordinationEnabled: () => boolean;
export declare function assertNotReturned(db: Db, taskId: number): Promise<void>;
export declare function closeTimers(db: Db, taskId: number, userId?: number): Promise<void>;
export {};
