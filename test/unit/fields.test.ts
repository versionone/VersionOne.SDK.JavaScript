import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { AgilityApiClient } from "../../src/client";
import type { RequestOptions, Transport } from "../../src/core/transport";
import { Schema } from "../../src/services/schema";
import { describe as describeFields, importantName } from "../../src/services/fields";
import { visibleColumns, visibleFields, visibleFieldsByAsset } from "../../src/wire/fields";
import { toMetamodel, type MetamodelDocument } from "../../src/wire/meta";

const schema = () => Schema.fromMetamodel(toMetamodel(JSON.parse(readFileSync(join(__dirname, "..", "..", "metamodel.json"), "utf8")) as MetamodelDocument));
function fake(answer: (o: RequestOptions) => unknown): Transport & { calls: RequestOptions[] } {
  const calls: RequestOptions[] = [];
  return { request: vi.fn(async (o: RequestOptions) => { calls.push(o); return answer(o); }) as Transport["request"], calls };
}
// As api/visibleFields answered on the API-testing instance (2026-11-14), trimmed.
const visibleAnswer = [{ assetType: "Story", fields: ["Custom_Demo_List", "Estimate", "Name", "Number", "Owners", "Scope", "Status"] }, { assetType: "Defect", fields: ["Name", "Number", "Resolution"] }];

describe("fields wire", () => {
  it("visibleFields repeats both keys on the query string and answers a map by type", async () => {
    const t = fake(() => visibleAnswer);
    const map = await visibleFields(t, ["Story", "Defect"], ["Scope:0", "Scope:5:99"]);
    expect(t.calls[0]!.path).toBe("/api/visibleFields?scopeOid=Scope%3A0&scopeOid=Scope%3A5&assetTypeToken=Story&assetTypeToken=Defect");
    expect(map.Story).toContain("Custom_Demo_List");
    expect(map.Defect).toEqual(["Name", "Number", "Resolution"]);
    expect(await visibleFields(t, [], ["Scope:0"])).toEqual({});
    await expect(visibleFields(fake(() => ({ nope: 1 })), ["Story"], ["Scope:0"])).rejects.toMatchObject({ code: "BAD_RESPONSE" });
  });

  it("visibleFieldsByAsset asks by oidToken and answers the flat list", async () => {
    const t = fake(() => ["Name", "Number"]);
    expect(await visibleFieldsByAsset(t, "Story:1:2")).toEqual(["Name", "Number"]);
    expect(t.calls[0]).toMatchObject({ path: "/api/visibleFieldsByAsset", query: { oidToken: "Story:1" } });
  });
});

// As api/visibleColumns answered on a local instance (2026-12-13), trimmed to three columns.
const columnsAnswer = [
  { assetType: "Story", columns: [
    { name: "Team", heading: "Team", headingToken: "ColumnHeading'Team", shortHeading: "ColumnShortHeading'Team", attributes: ["Team"], isSortable: true, isFilterable: true, isEditable: true, isRequired: false, isCustom: false },
    { name: "Comment", heading: "Change Comment", headingToken: "ColumnHeading'Comment", shortHeading: "ColumnShortHeading'Comment", attributes: ["ChangeComment"], isSortable: true, isFilterable: false, isEditable: false, isRequired: false, isCustom: false }
  ] }
];
const memberAnswer = [
  { assetType: "Member", columns: [
    { name: "Done3", heading: "Done Hrs.", headingToken: "ColumnHeading'Done3", shortHeading: "ColumnShortHeading'Done3", attributes: ["Actuals[Scope=$Scope;Timebox=$Timebox].Value.@Sum"], isSortable: true, isFilterable: true, isEditable: false, isRequired: false, isCustom: false }
  ] }
];

describe("visibleColumns wire", () => {
  it("repeats both keys on the query string and answers the columns by type, as the server spelled them", async () => {
    const t = fake(() => columnsAnswer);
    const map = await visibleColumns(t, ["Story"], ["Scope:0", "Scope:5:99"]);
    expect(t.calls[0]).toMatchObject({ method: "GET", path: "/api/visibleColumns?scopeOid=Scope%3A0&scopeOid=Scope%3A5&assetTypeToken=Story" });
    expect(map).toEqual({ Story: columnsAnswer[0]!.columns });
  });

  it("asks a global type with no scope, keeps a long attribute path whole, and asks nothing for no type", async () => {
    const t = fake(() => memberAnswer);
    const map = await visibleColumns(t, ["Member"], []);
    expect(t.calls[0]!.path).toBe("/api/visibleColumns?assetTypeToken=Member");
    expect(map.Member![0]!.attributes).toEqual(["Actuals[Scope=$Scope;Timebox=$Timebox].Value.@Sum"]);
    expect(await visibleColumns(t, [], ["Scope:0"])).toEqual({});
    expect(t.calls).toHaveLength(1);
  });

  it("keeps only the column's own fields, so a field the server adds later does not leak into the model", async () => {
    const extra = [{ assetType: "Story", columns: [{ ...columnsAnswer[0]!.columns[0]!, hiddenInSchemes: ["Scheme:1000"] }] }];
    const map = await visibleColumns(fake(() => extra), ["Story"], ["Scope:0"]);
    expect(Object.keys(map.Story![0]!).sort()).toEqual(["attributes", "heading", "headingToken", "isCustom", "isEditable", "isFilterable", "isRequired", "isSortable", "name", "shortHeading"]);
  });

  it("a failure never reads as an empty answer: what is not the shape is BAD_RESPONSE", async () => {
    for (const bad of [{ message: "nope" }, [{ assetType: "Story" }], [{ assetType: "Story", columns: [{ name: "Team" }] }], [{ assetType: "Story", columns: [{ ...columnsAnswer[0]!.columns[0]!, attributes: "Team" }] }]]) {
      await expect(visibleColumns(fake(() => bad), ["Story"], ["Scope:0"])).rejects.toMatchObject({ code: "BAD_RESPONSE" });
    }
  });

  it("is client.fields.visibleColumns, scopes optional for a global type", async () => {
    const t = fake(() => memberAnswer);
    const client = new AgilityApiClient({ baseUrl: "https://x" }, { transport: t, types: schema().cache });
    expect(await client.fields.visibleColumns(["Member"])).toEqual({ Member: memberAnswer[0]!.columns });
    expect(t.calls[0]!.path).toBe("/api/visibleColumns?assetTypeToken=Member");
  });
});

describe("fields service", () => {
  it("importantName reduces a scheme's token to the attribute when it belongs to the type or an ancestor", () => {
    expect(importantName("Story.Owners", ["Story", "PrimaryWorkitem", "Workitem"])).toBe("Owners");
    expect(importantName("Workitem.Owners", ["Story", "PrimaryWorkitem", "Workitem"])).toBe("Owners");
    expect(importantName("Defect.Resolution", ["Story", "PrimaryWorkitem"])).toBeNull();
    expect(importantName("Owners", ["Story"])).toBe("Owners");
  });

  it("describe joins meta's required, visibleFields and the scope's scheme into one answer", async () => {
    const t = fake((o) => (o.path.startsWith("/api/visibleFields") ? visibleAnswer : { requestId: "r", queryResult: { results: [[{ _oid: "Scope:0", Scheme: [{ _oid: "Scheme:1000", ImportantFields: ["Story.Owners", "Defect.Resolution", "Workitem.Estimate"], IsRequiredAtClose: "True" }] }]], resultMetaData: [], count: 1 } }));
    const client = new AgilityApiClient({ baseUrl: "https://x" }, { transport: t, types: schema().cache });
    const f = await client.fields.describe("Story", "Scope:0:7");
    expect(f).toEqual({ type: "Story", scope: "Scope:0", scheme: "Scheme:1000", required: ["Name", "Scope"], visible: visibleAnswer[0]!.fields, important: ["Estimate", "Owners"], requiredAtClose: true, lists: { Status: "StoryStatus" } });
    const body = (t.calls.find((c) => c.path === "/api/asset")!.body as unknown[])[0];
    expect(body).toMatchObject({ from: "Scope", with: { $scope: "Scope:0" }, page: { size: 1, start: 0 } });
  });

  it("describe loads the types its scheme query needs, so a client that has loaded nothing answers the same the first time", async () => {
    const document = JSON.parse(readFileSync(join(__dirname, "..", "..", "metamodel.json"), "utf8")) as MetamodelDocument;
    const t = fake((o) => (o.path.startsWith("/meta.v1/") ? document.AssetTypes[o.path.slice("/meta.v1/".length)] : o.path.startsWith("/api/visibleFields") ? visibleAnswer : { requestId: "r", queryResult: { results: [[{ _oid: "Scope:0", Scheme: [{ _oid: "Scheme:1000", ImportantFields: ["Story.Owners"], IsRequiredAtClose: "True" }] }]], resultMetaData: [], count: 1 } }));
    const client = new AgilityApiClient({ baseUrl: "https://x" }, { transport: t });
    const first = await client.fields.describe("Story", "Scope:0");
    expect(first).toMatchObject({ scheme: "Scheme:1000", important: ["Owners"], requiredAtClose: true });
    const paths = t.calls.map((c) => c.path);
    expect(paths.indexOf("/meta.v1/Scope")).toBeGreaterThanOrEqual(0);
    expect(paths.indexOf("/meta.v1/Scope")).toBeLessThan(paths.indexOf("/api/asset"));
    expect(await client.fields.describe("Story", "Scope:0")).toEqual(first);
  });

  it("describe answers an empty scheme and no visible entry without guessing", async () => {
    const t = fake((o) => (o.path.startsWith("/api/visibleFields") ? [] : { queryResult: { results: [[{ _oid: "Scope:9", Scheme: [] }]], resultMetaData: [], count: 1 } }));
    const f = await describeFields(t, schema(), "Story", "Scope:9");
    expect(f).toMatchObject({ scheme: null, visible: [], important: [], requiredAtClose: false, required: ["Name", "Scope"] });
  });
});
