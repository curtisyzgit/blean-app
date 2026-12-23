/**
 * Editing works only with `npm run dev` on your own computer. Signing in on the
 * live site never unlocks it, so nobody else can change the food data.
 */
export const canEdit = () => process.env.NODE_ENV === 'development';
