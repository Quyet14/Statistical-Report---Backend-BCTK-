import { DataSource, EntityManager } from 'typeorm';
type Db = DataSource | EntityManager;
export declare const dependenciesEnabled: () => boolean;
export declare function lockDependencyGraph(db: Db): Promise<void>;
export declare function assertDependenciesComplete(db: Db, id: number): Promise<void>;
export declare function assertDependentsNotStarted(db: Db, id: number): Promise<void>;
export declare function assertNoDependencyCycle(db: Db, taskId: number, parents: number[]): Promise<void>;
export {};
