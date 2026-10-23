import argon2 from 'argon2';

/**
 * Hashing de contraseñas con Argon2id (recomendado por OWASP).
 * El hash incluye sal aleatoria y parámetros, así que nunca se guarda la contraseña.
 */
export const hashPassword = (plain: string) => argon2.hash(plain, { type: argon2.argon2id });

export const verifyPassword = async (hash: string, plain: string) => {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
};
