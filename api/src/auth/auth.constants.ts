export const BCRYPT_ROUNDS = 12;
export const JWT_EXPIRES_IN = '1h';
export const ROLES_KEY = 'roles';

// Valid bcrypt hash of a throwaway string, compared against when an email is
// unknown so login timing does not reveal which emails are registered.
export const DUMMY_PASSWORD_HASH =
  '$2b$12$84SYj7eGXgLklXOTt7wsZeBUdMeWSPk/Q0gMXUIjA/6OC6MqRVwri';
