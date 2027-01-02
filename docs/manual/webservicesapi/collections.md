# Collections

> Collections store reusable image search definitions and expose the following endpoints:

| Method | Endpoint | Purpose |
|:---|:---|:---|
| `POST` | `/collection/create` | Creates a collection. |
| `GET` | `/collection/list` | Lists collections. |
| `GET` | `/collection/{id}/get` | Gets a collection. |
| `PUT` | `/collection/{id}/update` | Updates a collection. |
| `DELETE` | `/collection/{id}/delete` | Deletes a collection. |

Request and response schemas, `SearchFilter` payloads, and security requirements — `collection:read` and
`collection:write` — are defined in [`back-end/openapi.json`](https://github.com/picteus/picteus/blob/main/back-end/openapi.json)
and the [generated API reference](reference/picteus).

Saved collections can be evaluated directly by passing `collectionId` to image search and capability endpoints — see
[Images](images.md) —, and `GET /image/{id}/collectionIds` lists manual collections explicitly referencing an image.
For the collection data model, smart vs. manual collections, filter anatomy, and lifecycle rules, see
[Collections](../collections.md).
