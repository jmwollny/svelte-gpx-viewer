/** A keydown handler that calls `apply` when Enter is pressed. */
export const onEnter = (apply) => (e) => {
  if (e.key === 'Enter') apply();
};
