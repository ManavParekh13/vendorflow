// Regex-escape user search text so it is always matched literally (no ReDoS, no operators).
export const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchFilter = (q, fields) =>
  q ? { $or: fields.map((f) => ({ [f]: { $regex: escapeRegex(q), $options: 'i' } })) } : {};

export async function paginate(
  Model,
  filter,
  { page, limit, sort = { createdAt: -1, _id: -1 }, populate, select },
) {
  let query = Model.find(filter)
    .sort(sort)
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();
  if (populate) query = query.populate(populate);
  if (select) query = query.select(select);
  const [items, total] = await Promise.all([query, Model.countDocuments(filter)]);
  return { items, page, limit, total };
}

// "-name" -> { name: -1, _id: -1 }; the _id tiebreak keeps pages stable.
export const parseSort = (sort) => {
  const desc = sort.startsWith('-');
  const field = desc ? sort.slice(1) : sort;
  return { [field]: desc ? -1 : 1, _id: desc ? -1 : 1 };
};
