/* Settings saved in localStorage (keys still start with "breather.", the app's former name: kept so nothing is lost) */
export const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem("breather." + k);
      return v === null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    localStorage.setItem("breather." + k, JSON.stringify(v));
  },
};
