# Jellyfin library

How many films, series, episodes and songs the library holds.

## Provenance

Written clean-room from the vendor's own API documentation. No code, descriptor or fixture was
taken from another dashboard project.

- Jellyfin API: https://api.jellyfin.org/

## Endpoint

`GET /Items/Counts`

Authenticates with an API key in the `X-Emby-Token` header, the same credential the sessions
widget uses. The response is a flat object of counts per media kind. The widget reads six of them
and shows only the ones above zero, so a server with no music does not carry a cell that reads
`Songs 0` forever.

## Why it is separate from `jellyfin-sessions`

A manifest projects one response. Sessions and library counts are two endpoints, so they are two
widgets — the same split as `navidrome-playing` and `navidrome-library`. Place both to get a tile
that says something whether or not anyone is watching.

## Fixture

`fixtures/counts.upstream.json` follows the documented response shape; the counts in it are
invented, because the fixture is a public test file. Re-record with `neo catalog test --write`
after changing the projection.
