## What changed

## Why

## How I tested it
- [ ] `npm test` passes locally
- [ ] Tenant isolation still holds (new queries filter by `orgId`)
- [ ] New state changes write an audit log entry in the same transaction
