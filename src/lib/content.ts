import { cache } from "react";
import { db } from "./db";
import { viewer } from "./auth";
import type { Asset, GuestMessage, Kind, Memory, Settings, TripLocation, Viewer } from "./model";
import { uuidPattern } from "./model";

const grant = (target: string) => "(select s.id from love.share_access s join love.share_grants g on g.share_id = s.id where s.target_id = " + target +
  " and g.visitor_hash = $2::text and g.expires_at > now() and s.revoked_at is null and s.expires_at > now() order by s.created_at desc limit 1)";
const unlockedAlbum = "(album.visibility = 'password_protected' and grants.album_id is not null)";
const albumAvailable = "(album.id is null or (album.deleted_at is null and (album.visibility = 'public' or " + unlockedAlbum + ")))";
const unlockedItem = "(m.visibility = 'password_protected' and (grants.item_id is not null or " + unlockedAlbum + "))";
const itemAvailable = "(m.visibility = 'public' or " + unlockedItem + ")";
const available = "m.deleted_at is null and ($1::uuid is not null or (" + albumAvailable + " and " + itemAvailable + "))";
const joined = " from love.memories m left join love.album_items items on items.item_id = m.id left join love.memories album on album.id = items.album_id" +
  " left join lateral (select " + grant("m.id") + " as item_id, " + grant("album.id") + " as album_id) grants on true";
const columns = "m.*, items.album_id, (select a.id from love.media_assets a where a.memory_id = m.id and a.preview_key is not null order by (a.role = 'cover') desc, a.position, a.created_at limit 1) as cover_id, (select count(*)::int from love.likes l where l.memory_id = m.id) as likes";

export function credentials(current: Viewer): unknown[] {
  return [current.admin?.id ?? null, current.visitorHash];
}

export const settings = cache(async () => (await db.query<Settings>("select * from love.site_settings where id = 1"))[0]);
export const profiles = cache(async () => db.query<{ id: string; nickname: string; avatar_id: string | null; slot: number }>(
  "select id, nickname, avatar_id, slot from love.users order by slot"
));

export async function memories(options: {
  kinds?: Kind[]; onlyPublic?: boolean; featured?: boolean; search?: string; month?: string;
  category?: string; tag?: string; album?: string; limit?: number; order?: "oldest" | "newest" | "manual" | "added" | "random";
  includeAlbumItems?: boolean; offset?: number; from?: string; until?: string; requireCover?: boolean; includeRecurring?: boolean;
} = {}) {
  const current = options.onlyPublic ? { admin: null, visitorHash: null } : await viewer();
  const params = credentials(current);
  const filters = [available];
  function filter(value: unknown, condition: string) {
    params.push(value);
    filters.push(condition.replaceAll("?", "$" + params.length));
  }
  if (options.kinds) filter(options.kinds, "m.kind = any(?::text[])");
  if (options.featured) filters.push("m.featured");
  if (options.search) filter(options.search.slice(0, 100), "strpos(lower(m.title || ' ' || m.body), lower(?)) > 0");
  if (options.month) filter(options.month, "left(m.happened_on::text, 7) = ?");
  if (options.from) filter(options.from, options.includeRecurring
    ? "(m.happened_on >= ?::date or (m.kind='anniversary' and m.metadata->>'annual'='true'))"
    : "m.happened_on >= ?::date");
  if (options.until) filter(options.until, "m.happened_on < ?::date");
  if (options.requireCover) filters.push("exists(select 1 from love.media_assets f where f.memory_id=m.id and f.preview_key is not null)");
  if (options.category) filter(options.category, "m.category = ?");
  if (options.tag) filter(options.tag, "? = any(m.tags)");
  if (options.album) filter(options.album, "items.album_id = ?::uuid");
  else if (!options.includeAlbumItems) filters.push("items.album_id is null");
  const order = {
    oldest: "m.happened_on asc, m.created_at asc, m.id",
    newest: "m.happened_on desc, m.created_at desc, m.id",
    manual: "m.position asc, m.happened_on desc, m.created_at desc, m.id",
    added: "m.created_at desc, m.id",
    random: "random()"
  }[options.order ?? "newest"];
  params.push(options.limit ?? 36, options.offset ?? 0);
  return db.query<Memory>("select " + columns + joined + " where " + filters.join(" and ") +
    " order by " + order + " limit $" + (params.length - 1) + " offset $" + params.length, params);
}

export const memory = cache(async (id: string) => {
  if (!uuidPattern.test(id)) return null;
  const current = await viewer();
  const [row] = await db.query<Memory & { grant_id: string | null; album_visibility: string | null }>(
    "select " + columns + ", coalesce(grants.item_id, grants.album_id) as grant_id, album.visibility as album_visibility" + joined +
    " where m.id = $3 and " + available, [...credentials(current), id]
  );
  if (!row) return null;
  if (row.visibility !== "public" || (row.album_visibility && row.album_visibility !== "public")) {
    await recordAccess(current, row.grant_id, "memory.read", id);
  }
  return row;
});

export function assetsFor(id: string) {
  return db.query<Asset>("select * from love.media_assets where memory_id = $1 order by position, created_at", [id]);
}

export async function tripStops(id: string) {
  if ((await memory(id))?.kind !== "trip") return [];
  return db.query<TripLocation>("select name,latitude,longitude from love.trip_locations where trip_id=$1 order by position", [id]);
}

export async function authorizedAsset(id: string, request: Viewer) {
  if (!uuidPattern.test(id)) return null;
  const [row] = await db.query<Asset & { visibility: string; album_visibility: string | null; grant_id: string | null }>(
    "select a.*, m.visibility, album.visibility as album_visibility, coalesce(grants.item_id, grants.album_id) as grant_id" +
    joined + " join love.media_assets a on a.memory_id = m.id where a.id = $3 and " + available, [...credentials(request), id]
  );
  return row ?? null;
}

export async function recordAccess(request: Viewer, share: string | null, action: string, target: string) {
  await db.query("insert into love.access_logs(user_id,share_id,action,target) values($1,$2,$3,$4)", [
    request.admin?.id ?? null, share, action, target
  ]);
}

export async function publicMessages() {
  return db.query<GuestMessage>("select id,kind,author_name,body,status,created_at from love.messages where kind = 'guest' and status = 'approved' order by created_at desc limit 100");
}

export async function collectionFacets(kind: Kind) {
  return db.query<{ category: string; tags: string[] }>("select distinct m.category,m.tags" + joined + " where m.kind=$3 and " + available, [...credentials(await viewer()), kind]);
}

export async function yearOverview(year: number, timezone: string) {
  const current = await viewer();
  const params = [...credentials(current), year + "-01-01", (year + 1) + "-01-01", timezone];
  return db.query<{ kind: Kind; total: number }>(
    "select m.kind,count(*)::int as total" + joined + " where " + available +
    " and ((m.kind='photo' and exists(select 1 from love.media_assets a where a.memory_id=m.id and a.preview_key is not null) and (m.created_at at time zone $5)::date >= $3::date and (m.created_at at time zone $5)::date < $4::date) or" +
    " (m.kind in ('diary','trip','event') and m.happened_on >= $3::date and m.happened_on < $4::date) or" +
    " (m.kind='anniversary' and (m.happened_on >= $3::date and m.happened_on < $4::date or m.happened_on < $3::date and m.metadata->>'annual'='true'))) group by m.kind", params
  );
}
