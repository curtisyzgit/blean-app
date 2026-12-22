/**
 * Editing works only with `npm run dev` on your own computer. A published site
 * has no logins yet, so anyone could change the food data there.
 */
export const canEdit = () => process.env.NODE_ENV === 'development';
