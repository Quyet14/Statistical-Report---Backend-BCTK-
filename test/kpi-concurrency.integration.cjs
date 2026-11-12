// Called only by the disposable-schema backend integration harness.
module.exports = async ({ app, connection, request, tokenFor }) => {
  const assert = require('node:assert/strict');
  const ids = Array.from({ length: 100 }, (_, index) => 10000 + index);
  await connection.query(
    'INSERT INTO users(id,name,email,role,departmentId,isActive,tokenVersion) VALUES ?',
    [ids.map(id => [id, 'Load fixture', `load${id}@example.invalid`, 'staff', id % 2 ? 10 : 20, true, 0])],
  );
  try {
    await app.listen(0, '127.0.0.1');
    const timings = [];
    const started = performance.now();
    await Promise.all(ids.map(async id => {
      const time = performance.now();
      const response = await request(app.getHttpServer())
        .get(`/api/kpi/history/${id}`)
        .set('Authorization', tokenFor(id))
        .timeout({ response: 30000, deadline: 40000 });
      assert.equal(response.status, 200);
      assert.deepEqual(response.body, []);
      timings.push(performance.now() - time);
    }));
    const elapsedMs = Math.round(performance.now() - started);
    timings.sort((a, b) => a - b);
    console.log(JSON.stringify({ concurrencySmoke: true, syntheticAccounts: 100, concurrentRequests: 100, successfulRequests: timings.length, elapsedMs, p95Ms: Math.round(timings[94]), scope: 'Nest HTTP + JWT guard + disposable MySQL; excludes proxy/Redis/browser', productionRowsChanged: 0 }));
  } finally {
    await connection.query('DELETE FROM users WHERE id IN (?)', [ids]);
  }
};
