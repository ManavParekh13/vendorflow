import bcrypt from 'bcrypt';

const BCRYPT_COST = 12;

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

export const verifyPassword = (password, hash) => bcrypt.compare(password, hash);

// Compared against when the email is unknown, so both login paths cost one bcrypt compare (CR-07).
let dummyHash;
export const getDummyHash = async () =>
  (dummyHash ??= await bcrypt.hash('vendorflow-timing-equalizer', BCRYPT_COST));
