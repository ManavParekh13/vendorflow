// Regex-escape user search text so it is always matched literally (no ReDoS, no operators).
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchFilter = (q, fields) =>
  q ? { $or: fields.map((f) => ({ [f]: { $regex: escapeRegex(q), $options: 'i' } })) } : {};

export async function paginate(
  Model,
  filter,
  { page, limit, sort = { createdAt: -1, _id: -1 }, populate },
) {
  let query = Model.find(filter)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();
  if (populate) query = query.populate(populate);
  const [items, total] = await Promise.all([query, Model.countDocuments(filter)]);
  return { items, page, limit, total };
}
