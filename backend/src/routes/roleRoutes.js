const express = require('express');
const { z } = require('zod');
const { requirePermission } = require('../lib/session');
const { validateBody } = require('../middleware/validateRequest');
const { getRoles, getLiveMarkets, createRole, updateRole, patchRole, deleteRole } = require('../controllers/roleController');

const router = express.Router();

router.get('/', getRoles);
router.get('/live-markets', requirePermission('admin.roles.manage'), getLiveMarkets);
router.post('/', requirePermission('admin.roles.manage'), createRole);
router.put('/:key', requirePermission('admin.roles.manage'), updateRole);
router.patch('/:key', requirePermission('admin.roles.manage'), validateBody(z.strictObject({
  label: z.string().trim().min(1).max(100).optional(),
  permissions: z.array(z.string()).optional(),
}).refine(({ label, permissions }) => label !== undefined || permissions !== undefined)), patchRole);
router.delete('/:key', requirePermission('admin.roles.manage'), deleteRole);

module.exports = router;
