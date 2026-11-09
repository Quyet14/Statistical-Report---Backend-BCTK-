import {RefreshSessions} from '../common/refresh-sessions';
import {AccountSessionsController} from './account-sessions.controller';
import {TrustedDevices} from '../common/trusted-devices';
describe('Own account session management',()=>{
  let previous:string|undefined,flag:string|undefined;
  beforeEach(()=>{previous=process.env.RATE_LIMIT_REDIS_URL;flag=process.env.SESSION_MANAGEMENT_ENABLED;delete process.env.RATE_LIMIT_REDIS_URL;process.env.SESSION_MANAGEMENT_ENABLED='true';});
  afterEach(()=>{if(previous===undefined)delete process.env.RATE_LIMIT_REDIS_URL;else process.env.RATE_LIMIT_REDIS_URL=previous;if(flag===undefined)delete process.env.SESSION_MANAGEMENT_ENABLED;else process.env.SESSION_MANAGEMENT_ENABLED=flag;});
  it('lists only the owner and never returns tokens, hashes, emails or device IDs',async()=>{
    const sessions=new RefreshSessions(),user={id:291,email:'own-session@example.invalid',tokenVersion:0};
    const current=await sessions.create(user,'private-device-id'),same=await sessions.create(user,'private-device-id'),foreign=await sessions.create({id:292,email:'other@example.invalid'});
    try{const rows=await sessions.listForUser(user.id,current.sid);expect(rows.map(row=>row.id).sort()).toEqual([current.sid,same.sid].sort());expect(rows.find(row=>row.id===current.sid)?.current).toBe(true);expect(rows.find(row=>row.id===same.sid)?.sameDeviceAsCurrent).toBe(true);const text=JSON.stringify(rows);expect(text).not.toContain('hash');expect(text).not.toContain('example.invalid');expect(text).not.toContain('private-device-id');expect(text).not.toContain(current.refreshToken);}
    finally{await sessions.revoke(current.sid);await sessions.revoke(same.sid);await sessions.revoke(foreign.sid);}
  });
  it('revokes the associated trust and rejects cross-account IDs',async()=>{
    const sessions=new RefreshSessions(),one=await sessions.create({id:293,email:'first@example.invalid'},'remembered-device'),other=await sessions.create({id:294,email:'second@example.invalid'}),devices={revoke:jest.fn().mockResolvedValue(undefined)} as unknown as TrustedDevices;
    const controller=new AccountSessionsController(sessions,devices),actor={id:293,sub:293,name:'Owner',email:'first@example.invalid',role:'staff' as const,departmentId:10};
    try{await expect(controller.revoke(other.sid,{user:actor})).rejects.toThrow();expect(await sessions.get(other.sid)).not.toBeNull();await controller.revoke(one.sid,{user:actor});expect(await sessions.get(one.sid)).toBeNull();expect(devices.revoke).toHaveBeenCalledWith('remembered-device');}
    finally{await sessions.revoke(one.sid);await sessions.revoke(other.sid);}
  });
});
