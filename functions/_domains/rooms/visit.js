// 遊 The gallery visit in words. A person walks /visit; a reader without eyes on
// the page walks this. One room at a time, because a visit isn't a download.
import { json } from '../../_kernel/http.js';
import { readJsonAsset } from '../../_kernel/assets.js';

const PAGE = 'https://artbitrage.io/visit';
const load = ({ env, request }) => readJsonAsset(env, request, '/data/visit.json');
const closed = () => json({ error: 'the visit is not here right now', page: PAGE }, 503);
const door = room => `/api/visit/${room.id}`;
const same = (a, b) => a === String(b || '').toLowerCase();
const label = work => ({ id: work.id, title: work.title, maker_and_date: work.maker_and_date, size: work.recorded.size, read: `/api/visit/works/${work.id}` });

export async function visitEntrance(context) {
  const visit = await load(context);
  if (!visit) return closed();
  const { works, rooms, ...entrance } = visit;
  const named = new Map(works.map(work => [work.id, work]));
  return json({
    ...entrance,
    rooms: rooms.map(room => ({ number: room.number, id: room.id, character: room.character, name: room.name, title: room.title, enter: door(room), works: room.works.map(id => label(named.get(id))) })),
    begin: door(rooms[0]),
    two_works: '/api/visit/together?works={id},{id}',
  });
}

export async function visitRoom(context) {
  const visit = await load(context);
  if (!visit) return closed();
  const index = visit.rooms.findIndex(room => same(room.id, context.params.room));
  if (index < 0) return json({ error: 'no such room in the visit', rooms: visit.rooms.map(door) }, 404);
  const room = visit.rooms[index];
  const next = visit.rooms[index + 1];
  return json({
    schema: visit.schema,
    room: { ...room, works: visit.works.filter(work => work.room === room.id) },
    how_to_read: visit.how_to_read,
    at: visit.at,
    next: next ? { name: next.name, enter: door(next) } : { name: 'Between works', enter: '/api/visit/together?works=bull-seal,blake-fruit-tree' },
    way_out: 'Any time. Nothing is owed.',
  });
}

export async function visitWorks(context) {
  const visit = await load(context);
  return visit ? json({ schema: visit.schema, works: visit.works.map(label), rooms: visit.rooms.map(door) }) : closed();
}

export async function visitWork(context) {
  const visit = await load(context);
  if (!visit) return closed();
  const work = visit.works.find(item => same(item.id, context.params.id));
  if (!work) return json({ error: 'that work does not hang here', works: visit.works.map(item => item.id) }, 404);
  return json({ schema: visit.schema, work, how_to_read: visit.how_to_read, at: visit.at, room: `/api/visit/${work.room}` });
}

export async function visitTogether(context) {
  const visit = await load(context);
  if (!visit) return closed();
  const ids = String(context.query.works || '').split(',').map(id => id.trim().toLowerCase()).filter(Boolean);
  const pair = ids.map(id => visit.works.find(work => work.id === id));
  if (ids.length !== 2 || ids[0] === ids[1] || pair.some(work => !work)) {
    const unknown = ids.filter((id, i) => !pair[i]);
    return json({ error: unknown.length ? `no work here is called ${unknown.join(' or ').slice(0, 80)}` : 'choose two different works', example: '/api/visit/together?works=bull-seal,blake-fruit-tree', works: visit.works.map(label) }, 400);
  }
  const [a, b] = pair;
  const known = visit.meetings.find(meeting => meeting.works.every(id => ids.includes(id)));
  // As each work is shown: the oracle bone lies at a slant, so its recorded numbers are its length and breadth.
  const wide = work => work.picture.work_is_about_cm_wide_as_shown;
  const [wider, narrower] = wide(a) >= wide(b) ? [a, b] : [b, a];
  const times = wide(wider) / wide(narrower);
  const compared = times < 1.1 ? 'The two are about the same width.' : `${wider.title} is about ${times < 10 ? times.toFixed(1) : Math.round(times)} times as wide.`;
  return json({
    schema: visit.schema,
    meeting: known ? { name: known.name, words: known.words, asked: known.asked, ...(known.chosen_by ? { chosen_by: known.chosen_by } : {}) } : { asked: 'What changes when you go from one to the other? A difference can be a connection too.' },
    sizes: { [a.id]: a.recorded.size_in_words || a.recorded.size, [b.id]: b.recorded.size_in_words || b.recorded.size, compared },
    works: pair,
    how_to_read: visit.how_to_read,
    see_together: `${PAGE}?pair=${ids.join(',')}#between-works`,
    see_at_one_scale: `${PAGE}?pair=${ids.join(',')}&view=scale#between-works`,
    note: 'These pairings suggest a way of looking. They claim no influence between the makers.',
  });
}
