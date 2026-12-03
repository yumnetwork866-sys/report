const assert = require('node:assert/strict');
const test = require('node:test');
const { mockModule } = require('./helpers/mockModule');

test('renaming a role and saving its permissions update separate fields', async (t) => {
  const role = {
    key: 'market_editor', label: 'LIVE Malaysia', description: 'Live support',
    permissions: ['shop.live.view.region.MY'], is_system: false,
  };
  const writes = [];
  role.update = async (changes) => {
    writes.push(changes);
    Object.assign(role, changes);
  };
  t.after(mockModule(require.resolve('../src/models'), {
    Role: { findByPk: async (key) => key === role.key ? role : null },
    User: { count: async () => 2 },
  }));
  const routesPath = require.resolve('../src/routes/roleRoutes');
  const controllerPath = require.resolve('../src/controllers/roleController');
  const router = require(routesPath);
  t.after(() => {
    delete require.cache[routesPath];
    delete require.cache[controllerPath];
  });
  const { route } = router.stack.find((layer) => layer.route?.methods.patch);
  const request = (body, permissions = ['admin.roles.manage']) => new Promise((resolve, reject) => {
    route.dispatch({ method: 'PATCH', params: { key: role.key }, body, session: { role: 'member', permissions } }, {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      json(data) { resolve({ status: this.statusCode, body: data }); },
    }, (error) => reject(error || new Error('Route did not respond')));
  });

  assert.equal((await request({ label: 'Changed' }, ['admin.users.view'])).status, 403);
  assert.equal((await request({ label: '  ' })).status, 400);
  const renamed = await request({ label: ' LIVE Southeast Asia ' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.label, 'LIVE Southeast Asia');
  assert.deepEqual(renamed.body.permissions, ['shop.live.view.region.MY']);
  assert.deepEqual(Object.keys(writes[0]).sort(), ['label', 'updated_at']);

  const updated = await request({ permissions: ['shop.live.view.region.VN'] });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.label, 'LIVE Southeast Asia');
  assert.equal(updated.body.description, 'Live support');
  assert.deepEqual(updated.body.permissions, ['shop.live.view.region.VN']);
  assert.deepEqual(Object.keys(writes[1]).sort(), ['permissions', 'updated_at']);

  role.is_system = true;
  assert.equal((await request({ label: 'System rename' })).status, 400);
  assert.equal(writes.length, 2);
});
