// Interactive SPA app-screen routes stay live and crawlable (noindex,follow) and are left out of sitemap.xml.
// Static content hubs (/, /machines/, /methodology-guide/, /cheatsheet-library/, /oscp-exam-simulator/, /oscp-points-calculator/) are the indexed copies.
const SITEMAP_EXCLUDE = ['/tracker/', '/methodology/', '/analytics/', '/vault/', '/writeup/', '/notes/', '/exam/', '/cheatsheets/', '/reverse-shell/'];
module.exports = { SITEMAP_EXCLUDE };
