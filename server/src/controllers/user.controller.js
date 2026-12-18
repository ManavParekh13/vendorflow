import * as userService from '../services/user.service.js';
import { sendSuccess } from '../utils/response.js';

export const list = async (req, res) =>
  sendSuccess(res, await userService.listUsers(req.valid.query));

export const create = async (req, res) =>
  sendSuccess(res, await userService.createUser(req.user, req.valid.body), 'User created', 201);

export const changeRole = async (req, res) =>
  sendSuccess(
    res,
    await userService.changeRole(req.user, req.valid.params.id, req.valid.body.role),
    'Role updated',
  );

export const changeStatus = async (req, res) =>
  sendSuccess(
    res,
    await userService.changeStatus(req.user, req.valid.params.id, req.valid.body.status),
    'Status updated',
  );
