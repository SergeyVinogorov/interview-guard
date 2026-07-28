// Minimal ANSI color helper - avoids adding a dependency (chalk/picocolors)
// for what's just a handful of wrap-in-escape-codes functions.

function supportsColor() {
  if (process.env.NO_COLOR) return false;
  if (process.env.FORCE_COLOR) return true;
  return Boolean(process.stdout.isTTY);
}

function wrap(code) {
  return (text) => (supportsColor() ? `\x1b[${code}m${text}\x1b[0m` : text);
}

export const red = wrap('31');
export const yellow = wrap('33');
export const green = wrap('32');
export const dim = wrap('2');
export const bold = wrap('1');
