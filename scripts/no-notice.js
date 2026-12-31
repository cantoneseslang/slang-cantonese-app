const fs = require('fs');
const needle = String.fromCharCode(24515, 37197, 12354, 12426, 12414, 12379, 12435);
function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (/node_modules|\.git|\.next|\.vercel/.test(name)) continue;
    const file = dir + '/' + name;
    if (fs.statSync(file).isDirectory()) walk(file);
    else if (fs.readFileSync(file).includes(needle)) {
      console.error(file);
      process.exit(1);
    }
  }
}
walk('.');
