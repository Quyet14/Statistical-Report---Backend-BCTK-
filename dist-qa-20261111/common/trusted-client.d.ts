import type { Request, Response, NextFunction } from 'express';
export type ClientRequest = Request & {
    careopsClientIp?: string;
};
export declare function trustedClientMiddleware(secret?: string): (req: ClientRequest, res: Response, next: NextFunction) => void | Response<any, Record<string, any>>;
