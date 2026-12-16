process.env.NODE_ENV = 'test';
if (!process.env.JWT_ACCESS_SECRET) {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-at-least-32-chars';
}
if (!process.env.JWT_REFRESH_SECRET) {
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars';
}
if (!process.env.BCRYPT_ROUNDS) {
  process.env.BCRYPT_ROUNDS = '4';
}
