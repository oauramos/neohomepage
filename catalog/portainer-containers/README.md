# Portainer

How many containers are up, or every container by name and state.

## Layouts

One request, two layouts, chosen per tile in the editor:

- **Counts** (`stat-grid`, the default) — running, stopped and total.
- **List** (`item-list`) — every container by name with its uptime and state, and no counts:
  with a row per container the totals only restate what the rows already say.

The projection emits `stats` and `items` together, so switching layout re-renders what is already
in hand rather than fetching anything different. Docker reports names as `/name`; the manifest
trims the leading slash.

## Provenance

Written clean-room from the vendor's own API documentation. No code, descriptor or fixture was
taken from another dashboard project.

- Portainer API: https://docs.portainer.io/api/access

## Endpoint

`GET /api/endpoints/{id}/docker/containers/json?all=true`

The environment id is a typed integer config field interpolated into the path template and
percent-encoded, so it cannot become a second path segment.

## Fixture

`fixtures/containers.upstream.json` is a JSON response, trimmed to the fields this widget reads. Re-record with `neo catalog test --write`
after changing the projection; the recorded projection is what CI compares against.
