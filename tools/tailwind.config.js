// The app's look (assets/theme.js), for the styles compiled by tools/build.mjs.
const path = require("path");
require("../assets/theme.js");
const at = (p) => path.join(__dirname, "..", p);
module.exports = { content: [at("index.html"), at("remix.html"), at("assets/*.js")], ...globalThis.OER_THEME };
