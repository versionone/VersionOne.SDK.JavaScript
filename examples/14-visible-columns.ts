/**
 * Visible columns: the columns the product's grids show for an asset type
 * in a project, with `client.fields.visibleColumns`, and a read that fills
 * them. Writes nothing.
 *
 *   V1_URL=… V1_ACCESS_TOKEN=… node examples/14-visible-columns.ts [type in a project: Story, Defect, Epic…]
 */
import { AgilityApiClient } from "@versionone/agility-sdk";

const { V1_URL, V1_ACCESS_TOKEN } = process.env;
if (!V1_URL || !V1_ACCESS_TOKEN) throw new Error("set V1_URL and V1_ACCESS_TOKEN");
const client = new AgilityApiClient({ baseUrl: V1_URL, accessToken: V1_ACCESS_TOKEN });
const type = process.argv[2] ?? "Story";

// The project's scheme decides which columns show, so the answer is for a
// set of scopes (a column visible in any one of them is listed). A global
// type such as Member takes no scope at all.
const columns = (await client.fields.visibleColumns([type], ["Scope:0"]))[type] ?? [];
console.log(`${type} in Scope:0: ${columns.length} columns, ${columns.filter((c) => c.isCustom).length} of them custom`);

// No order is promised: the grid that shows them owns it. Most columns have
// no short heading of their own and answer the unresolved token
// (ColumnShortHeading'Status, or CustomColumnShortHeading'Item8 for a
// custom field); fall back to the heading then.
const shown = columns.filter((c) => ["Title", "Status", "Owner", "Estimate"].includes(c.name) || c.isCustom).slice(0, 6);
for (const c of shown) {
  const short = /ColumnShortHeading'/.test(c.shortHeading) ? c.heading : c.shortHeading;
  console.log(`  ${c.name.padEnd(10)} ${short.padEnd(24)} needs ${c.attributes.join(", ")}${c.isSortable ? " (sorts)" : ""}`);
}

// A column names every attribute path it needs: select them all to fill it.
// A path may carry a variable such as $Scope, which the read supplies with
// `with`; this one supplies only $Scope and leaves out paths needing more.
const select = [...new Set(shown.flatMap((c) => c.attributes))].filter((a) => (a.match(/\$\w+/g) ?? []).every((v) => v === "$Scope"));
const rows = await client.query({ from: type, select, filter: ["Scope=$Scope"], with: { $Scope: "Scope:0" }, page: { size: 3, start: 0 } });
console.log(`${rows.length} ${type} rows read with those ${select.length} attributes`);
