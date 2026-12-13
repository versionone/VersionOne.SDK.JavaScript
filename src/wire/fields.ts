/**
 * The field-visibility wire module: which attributes the product shows for
 * an asset type in a scope. Two GET endpoints, both answering attribute
 * NAMES, narrower than everything meta.v1 reports — the workspace's
 * configuration (which custom fields are displayed, say) is applied only
 * here. Verified against the API-testing instance and the server's
 * source (2026-11-14):
 *
 *   api/visibleFields?scopeOid=Scope:0&assetTypeToken=Story&assetTypeToken=Defect
 *     Both parameters REPEAT (not comma lists). Answers one entry per
 *     type, { assetType, fields }, fields sorted and de-duplicated, custom
 *     fields included once configured for display. A global asset type
 *     (no scope context) ignores scopeOid; mixing global and non-global
 *     types is 400 "Cannot mix global and non-global asset types"; an
 *     unknown type is 400.
 *   api/visibleFieldsByAsset?oidToken=Story:1234
 *     The same for one asset, its own Scope as the context; a flat list.
 *     An asset of a global type (a Member) answers 500 on the instance.
 *
 * And one that answers COLUMNS, the units the product's grids show,
 * rather than attribute names. Verified against a local instance and the
 * API-testing instance, and the server's source (2026-12-13):
 *
 *   api/visibleColumns?scopeOid=Scope:0&assetTypeToken=Story&assetTypeToken=Defect
 *     Both parameters repeat, as above. Answers one entry per type,
 *     { assetType, columns }, each column { name, heading, headingToken,
 *     shortHeading, attributes, isSortable, isFilterable, isEditable,
 *     isRequired, isCustom }, in no promised order. `heading` is localized;
 *     `shortHeading` is too, but most columns have none and answer the
 *     unresolved token ("ColumnShortHeading'Team", and for a custom field's
 *     column "CustomColumnShortHeading'Item8"). `attributes` are paths
 *     relative to the type, and may be long ones
 *     ("Actuals[Scope=$Scope;Timebox=$Timebox].Value.@Sum"). A column
 *     visible in any one of the scopes is listed (from the source: one
 *     ambit over all the scopes; not shown live). No type is 400 "At least
 *     one asset type is required"; a non-global type with no scope is 400
 *     "At least one scope is required for non-global asset types"; a
 *     global type (Member) needs none; mixing the two is 400, as above; an
 *     unknown type is 400. A scope that does not exist is not checked: it
 *     answers 200 as if it were a scope with nothing hidden.
 */
import { ApiError } from "../core/errors";
import type { Transport } from "../core/transport";
import type { Oid } from "../types/asset";
import type { AssetTypeToken } from "../types/metamodel";
import { momentless } from "../types/oid";

interface VisibleFieldsEntry { assetType: string; fields: string[] }

/** The attributes shown for each type in the scopes given: a map from type token to sorted attribute names. */
export async function visibleFields(transport: Transport, types: readonly AssetTypeToken[], scopes: readonly Oid[]): Promise<Record<AssetTypeToken, string[]>> {
  if (!types.length) return {};
  // The endpoint wants repeated keys; the transport's query map cannot spell that, so the string is built here.
  const params = [...scopes.map((s) => `scopeOid=${encodeURIComponent(momentless(s))}`), ...types.map((t) => `assetTypeToken=${encodeURIComponent(t)}`)].join("&");
  const answer = await transport.request<unknown>({ method: "GET", path: `/api/visibleFields?${params}`, responseType: "json" });
  if (!Array.isArray(answer)) throw new ApiError("api/visibleFields did not answer a list", 200, "BAD_RESPONSE", answer);
  const out: Record<AssetTypeToken, string[]> = {};
  for (const entry of answer as VisibleFieldsEntry[]) if (entry && typeof entry.assetType === "string") out[entry.assetType] = Array.isArray(entry.fields) ? entry.fields.filter((f): f is string => typeof f === "string") : [];
  return out;
}

/** One column of a grid, as api/visibleColumns answers it. */
export interface VisibleColumn {
  /** The column's name, the key to use for it; a custom field's column has an instance-specific one (Item8). */
  name: string;
  /** The heading, localized for the caller in the instance's own terms. */
  heading: string;
  /** The localization token behind `heading`. */
  headingToken: string;
  /** The short heading; for most columns the unresolved token (ColumnShortHeading'…, CustomColumnShortHeading'…): fall back to `heading` then. */
  shortHeading: string;
  /** Every attribute path the column needs, relative to the asset type: select them all to fill it. */
  attributes: string[];
  isSortable: boolean;
  isFilterable: boolean;
  isEditable: boolean;
  /** The first of `attributes` is required on the type it belongs to (for a joined path, the joined type). */
  isRequired: boolean;
  isCustom: boolean;
}

const COLUMN_STRINGS = ["name", "heading", "headingToken", "shortHeading"] as const;
const COLUMN_FLAGS = ["isSortable", "isFilterable", "isEditable", "isRequired", "isCustom"] as const;

function toColumn(raw: unknown, answer: unknown): VisibleColumn {
  const c = raw as Record<string, unknown> | null;
  const ok = !!c && COLUMN_STRINGS.every((k) => typeof c[k] === "string") && COLUMN_FLAGS.every((k) => typeof c[k] === "boolean") && Array.isArray(c.attributes) && c.attributes.every((a) => typeof a === "string");
  if (!ok) throw new ApiError("api/visibleColumns answered a column without the fields a column has", 200, "BAD_RESPONSE", answer);
  const out = {} as Record<string, unknown>;
  for (const k of [...COLUMN_STRINGS, ...COLUMN_FLAGS]) out[k] = c![k];
  out.attributes = [...(c!.attributes as string[])];
  return out as unknown as VisibleColumn;
}

/**
 * The columns shown for each type in the scopes given: a map from type
 * token to its columns, in the order the server answered them (none is
 * promised). A global type (Member) needs no scope; every other type
 * needs at least one, and the server refuses the request without.
 */
export async function visibleColumns(transport: Transport, types: readonly AssetTypeToken[], scopes: readonly Oid[]): Promise<Record<AssetTypeToken, VisibleColumn[]>> {
  if (!types.length) return {};
  const params = [...scopes.map((s) => `scopeOid=${encodeURIComponent(momentless(s))}`), ...types.map((t) => `assetTypeToken=${encodeURIComponent(t)}`)].join("&");
  const answer = await transport.request<unknown>({ method: "GET", path: `/api/visibleColumns?${params}`, responseType: "json" });
  if (!Array.isArray(answer)) throw new ApiError("api/visibleColumns did not answer a list", 200, "BAD_RESPONSE", answer);
  const out: Record<AssetTypeToken, VisibleColumn[]> = {};
  for (const entry of answer as { assetType?: unknown; columns?: unknown }[]) {
    if (!entry || typeof entry.assetType !== "string" || !Array.isArray(entry.columns)) throw new ApiError("api/visibleColumns answered an entry without assetType and columns", 200, "BAD_RESPONSE", answer);
    out[entry.assetType] = entry.columns.map((c) => toColumn(c, answer));
  }
  return out;
}

/** The attributes shown for one asset, in its own Scope. */
export async function visibleFieldsByAsset(transport: Transport, oid: Oid): Promise<string[]> {
  const answer = await transport.request<unknown>({ method: "GET", path: "/api/visibleFieldsByAsset", query: { oidToken: momentless(oid) }, responseType: "json" });
  if (!Array.isArray(answer)) throw new ApiError("api/visibleFieldsByAsset did not answer a list", 200, "BAD_RESPONSE", answer);
  return answer.filter((f): f is string => typeof f === "string");
}
