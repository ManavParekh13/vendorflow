export const sendSuccess = (res, data, message = 'OK', status = 200) =>
  res.status(status).json({ success: true, data, message });

export const sendError = (res, status, code, message) =>
  res.status(status).json({ success: false, error: { code, message } });
