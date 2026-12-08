# ValueChange: value changes of system variables by long polling

The JSON-RPC methods `ValueChange.*` of the JSON API (`/api/homematic.cgi`)
deliver the changes of system variables (or of other objects of ReGaHss, e.g.
data points of devices) to a client as soon as they happen, instead of
polling all system variables in intervals, e.g. for the integrations of other
systems (openHAB, ioBroker, Home Assistant, Node-RED, …). See
[OpenCCU/OpenCCU#258](https://github.com/OpenCCU/OpenCCU/issues/258).

The client always connects to the CCU: the CCU does not need to reach the
client (no callback URL). A waiting poll does not block other requests of
the JSON API, the WebUI or ReGaHss.

Requires ReGaHss R1.00.0388.0278 or later. The methods need a session of a
user (`Session.login`) and its ID as `_session_id_`; a client can only be
used by the session which registered it.

## Methods

### ValueChange.subscribe

Registers a client.

| Parameter | Type | |
|---|---|---|
| `_session_id_` | string | session ID |
| `ids` | string or array | optional: IDs of the objects, separated by commas, or `"sysvars"` for all system variables, also the ones created later (default: `"sysvars"`) |
| `maxWait` | number | optional: maximum time a poll waits for changes in ms (default: 30000, at most 60000) |
| `minWait` | number | optional: minimum time a poll waits before it answers with the first change, to collect further ones, in ms (default: 0, at most `maxWait`) |

Result: `{"client": "1834502147"}`. Error 409 if all clients of ReGaHss (16)
are in use.

### ValueChange.poll

Waits until a value changes, at most `maxWait`, and returns all changes since
the last poll, in their order.

| Parameter | Type | |
|---|---|---|
| `_session_id_` | string | session ID which registered the client |
| `client` | string | ID of the client |

Result:

```json
{
  "changes": [
    {"id": "2256", "time": "2026-12-03 18:00:01", "value": 21.5},
    {"id": "2257", "time": "2026-12-03 18:00:02", "value": true},
    {"id": "2259", "time": "2026-12-03 18:00:04", "value": "text"}
  ],
  "lost": 0
}
```

- `id`: ID of the object (as returned e.g. by `SysVar.getAll`)
- `time`: local time of the change
- `value`: logic values as `true`/`false`, numbers as numbers (a value list
  as the index of its entry), everything else as string
- `lost`: number of changes lost because the buffer of the client (about 500
  changes) was full: the client should read all values again

`changes` is empty if nothing changed within `maxWait`.

### ValueChange.getValues

Returns the current values of the objects of the client, in the form of
`ValueChange.poll` (without `time`), e.g. to read all values after
subscribing or after lost changes.

| Parameter | Type | |
|---|---|---|
| `_session_id_` | string | session ID which registered the client |
| `client` | string | ID of the client |
| `ids` | string or array | optional: IDs of subscribed objects, or `"sysvars"` (default) |

### ValueChange.unsubscribe

Unregisters the client. Result: `true` if it was unregistered.

## Errors

| Code | Message | |
|---|---|---|
| 404 | `unknown client` | The client is not registered (any more), e.g. after not polling for twice `maxWait` or after a restart of ReGaHss, or it belongs to another session: subscribe again and read all values. |
| 406 | `invalid argument (…)` | An argument is not valid, e.g. `ids` with something else than IDs or `"sysvars"`. |
| 409 | `no free client` | All clients of ReGaHss are in use. |

## Usage

1. `Session.login`, then `ValueChange.subscribe` (e.g. with the default
   `"sysvars"`).
2. Read the current values: `ValueChange.getValues` (and the names and types
   of the system variables, e.g. with `SysVar.getAll`).
3. Loop: call `ValueChange.poll` and process its changes, then poll again at
   once. Use an HTTP timeout somewhat longer than `maxWait`. If `lost` is not
   0, read all values again. A change of an unknown ID is a system variable
   created later: read its name and type.
4. On the error 404 (or a failed request, e.g. while the CCU restarts), start
   again with `ValueChange.subscribe` and step 2.
5. When the client ends: `ValueChange.unsubscribe`, then `Session.logout`.

Renew the session as usual (`Session.renew`).

The methods use the client interface of ReGaHss, which can also be used from
ReGa scripts directly: `dom.ClientRegisterPolling()`,
`dom.ClientAddObjectIDs()`, `dom.ClientMaxResponseTime()`,
`dom.ClientMinResponseTime()`, `dom.ClientPollData()`,
`dom.ClientGetSubscribedValues()` and `dom.ClientUnregisterPolling()`.
