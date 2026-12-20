# AGENTS.md - TFHKA Printer Compatibility implementation

## Mission
Implement model-aware printer discovery, preset-based onboarding and reliable print jobs for the Fiscal Document Renderer & Print Engine. Treat the provided JSON presets as source evidence, not as permission to guess unknown hardware facts.

## Non-negotiable invariants
1. XML fiscal source is immutable; the printer adapter only renders/transports output.
2. Never infer a part number or fiscal model from a marketing family name alone.
3. Never send raw ESC/POS to a fiscal printer unless the vendor-approved fiscal adapter/protocol explicitly authorizes it.
4. Do not apply configuration or pair Bluetooth silently. User confirmation is required for pairing, network binding, NVRAM changes and test print.
5. No invented VID/PID, Bluetooth UUID, TCP port, command code, model suffix or paper width. Unknown stays unknown until captured from an exact physical unit or OEM technical publication.
6. No cross-tenant device discovery, storage, selection or print job access.
7. A print timeout after bytes are sent is `unknown`, not `failed`; never auto-resend.
8. A CAFE QR may not be scaled below its physical size requirement. Block incompatible paper/print profiles rather than omitting tax data.

## Suggested agent lanes
- **Hardware Research Agent**: obtain exact model/part/firmware references; update profiles with source links and evidence.
- **Discovery Agent**: implement USB/IEEE1284, mDNS/IPP/SNMP, Windows/CUPS and native Bluetooth enumeration. Keep scans opt-in and local.
- **Adapter Agent**: implement OS spooler, Epson ePOS, Star SDK, confirmed ESC/POS and vendor mobile SDK connectors.
- **Template Agent**: render PDF/thermal artifacts from the canonical fiscal document model; keep field provenance.
- **Frontend Agent**: build connect wizard, preset selection, connection test, preview and tenant-scoped printer settings.
- **QA Agent**: physical device matrix, exact part number verification, QR scan, status faults, cable loss and no-duplicate testing.
- **Security Agent**: local agent hardening, pairing token, Origin/CSRF, local network scope, device ACL and audit.

## Work order
1. Validate schema and load preset catalog.
2. Implement generic OS spooler path for PDF printers (HP).
3. Implement Epson ePOS + Epson OS driver connectors for TM-T20III/TM-m30III/TM-T88VII.
4. Implement Star connector via Star SDK; do not force ESC/POS on all SKUs.
5. Implement Xprinter/3nStar via manufacturer SDK and command-specific profile.
6. Hold HKA80 fiscal adapter until vendor fiscal SDK/protocol is obtained.
7. Run hardware lab tests and mark each profile `verified_on_hardware` only after evidence is stored.

## Definition of done
Each enabled preset has exact SKU, firmware range, source evidence, tested connection, actual measured print width/dots, Spanish glyph/QR test artifact, status test, and supported OS/transport matrix.
