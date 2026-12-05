// Interactive SPA app-screen routes stay live and crawlable (noindex,follow) and are left out of sitemap.xml.
// Static content hubs (/, /machines/, /methodology-guide/, /cheatsheet-library/, /oscp-exam-simulator/, /oscp-points-calculator/) are the indexed copies.
const SITEMAP_EXCLUDE = ['/tracker/', '/methodology/', '/analytics/', '/vault/', '/writeup/', '/notes/', '/exam/', '/cheatsheets/', '/reverse-shell/'];
// Low-traffic certification lists: live (HTTP 200) but noindex,follow, out of the sitemap, llms files and every link list.
const NOINDEX_HUBS = ['/cwee-like-machines/'];
// Pages that earned Google clicks (GSC, Sep-Dec 2026) stay indexable even though their template would park them.
const KEEP_INDEXED_MACHINES = new Set(['htb-vaccine', 'thm-neighbour', 'thm-epoch', 'htb-base', 'thm-agent-t', 'htb-pennyworth', 'htb-meow', 'htb-knife']);
const KEEP_INDEXED_NOTES = new Set(['05-windows-privesc-lolbas']);
const NOINDEX_HUB_LINK_RE = new RegExp('<a href="(?:' + NOINDEX_HUBS.join('|') + ')">([^<]*)</a>', 'g');
/** Removes links to the noindex hubs from an indexable page: whole list items and chips go, links in prose become plain text. */
function scrubNoindexHubLinks(html) {
  const li = new RegExp('<li><a href="(?:' + NOINDEX_HUBS.join('|') + ')">[^<]*</a></li>', 'g');
  const chip = new RegExp('(<div class="chips">|</a>)<a href="(?:' + NOINDEX_HUBS.join('|') + ')">[^<]*</a>(?=<a |</div>)', 'g');
  return html.replace(li, '').replace(chip, '$1').replace(chip, '$1').replace(chip, '$1').replace(NOINDEX_HUB_LINK_RE, '$1');
}
module.exports = { SITEMAP_EXCLUDE, NOINDEX_HUBS, KEEP_INDEXED_MACHINES, KEEP_INDEXED_NOTES, scrubNoindexHubLinks };
