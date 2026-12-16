import { Router } from 'express';

import sandboxController from '@/controllers/sandbox.controller';

const router: Router = Router();

router.get('/', (req, res) => sandboxController.list(req, res));
router.post('/', (req, res) => sandboxController.create(req, res));
router.get('/:id', (req, res) => sandboxController.get(req, res));
router.put('/:id', (req, res) => sandboxController.update(req, res));
router.delete('/:id', (req, res) => sandboxController.destroy(req, res));
router.post('/:id/deployments', (req, res) => sandboxController.deploy(req, res));
router.get('/:id/log', (req, res) => sandboxController.getLog(req, res));
router.post('/:id/tickets', (req, res) => sandboxController.createTicket(req, res));

export default router;
